#!/usr/bin/env python3
"""PanelForge Music Studio local-only AudioCraft and Demucs worker.

This worker deliberately uses only already-present Python packages and model
files. It disables Hugging Face/Transformers online resolution and refuses to
download missing model weights.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import traceback
import wave
from pathlib import Path


def emit(payload: dict) -> None:
    print("JSON_RESULT:" + json.dumps(payload, ensure_ascii=False), flush=True)


def offline_environment() -> None:
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    os.environ["HF_HUB_DISABLE_PROGRESS_BARS"] = "1"
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    os.environ["TOKENIZERS_PARALLELISM"] = "false"


def get_device(torch, requested: str = "auto", model_id: str = ""):
    if requested == "cpu":
        return "cpu"
    if requested == "cuda":
        if not torch.cuda.is_available():
            raise RuntimeError("CUDA was requested but PyTorch reports no available CUDA device.")
        return "cuda"
    # Keep the larger 1.5B Medium models off the user's 8 GB RTX 3070 Ti by default
    # to avoid VRAM overcommit; this conservative CPU route can be slower.
    if model_id in {"facebook/musicgen-medium", "facebook/audiogen-medium"}:
        return "cpu"
    return "cuda" if torch.cuda.is_available() else "cpu"


def save_pcm16(path: Path, tensor, sample_rate: int) -> None:
    import numpy as np
    import torch

    audio = tensor.detach().to(device="cpu", dtype=torch.float32)
    if audio.ndim == 1:
        audio = audio.unsqueeze(0)
    audio = audio.clamp(-1, 1).transpose(0, 1).contiguous().numpy()
    pcm = (audio * 32767.0).round().astype(np.int16).tobytes()
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as output:
        output.setnchannels(int(audio.shape[1]))
        output.setsampwidth(2)
        output.setframerate(int(sample_rate))
        output.writeframes(pcm)


def generate(args) -> int:
    offline_environment()
    import torch

    model_id = args.model
    model_path = Path(args.model_path).resolve()
    output_path = Path(args.output).resolve()
    if not model_path.is_dir():
        raise RuntimeError(f"Local model folder is missing: {model_path}. Downloads are disabled.")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    device = get_device(torch, args.device, model_id)
    print(f"[Music Studio] AudioCraft engine selected; device={device}; model={model_id}", flush=True)
    print(f"[Music Studio] Offline model path: {model_path}", flush=True)

    prompt_parts = [args.prompt or "instrumental music"]
    if args.style:
        prompt_parts.append(args.style)
    if args.mood:
        prompt_parts.append("mood: " + args.mood)
    if args.tempo:
        prompt_parts.append("tempo: " + args.tempo)
    if args.negative:
        prompt_parts.append("avoid: " + args.negative)
    prompt = ", ".join(part for part in prompt_parts if part)

    if model_id == "facebook/audiogen-medium":
        from audiocraft.models import AudioGen
        model = AudioGen.get_pretrained(str(model_path), device=device)
        remaining = max(1.0, min(float(args.duration), 120.0))
        chunks = []
        while remaining > 0.01:
            part = min(30.0, remaining)
            model.set_generation_params(duration=part, temperature=args.temperature, cfg_coef=args.guidance)
            with torch.inference_mode():
                wav = model.generate([prompt])
            chunks.append(wav[0].detach().to("cpu", dtype=torch.float32))
            remaining -= part
        audio = torch.cat(chunks, dim=-1)
        sample_rate = int(model.sample_rate)
    else:
        from transformers import AutoProcessor, MusicgenForConditionalGeneration
        processor = AutoProcessor.from_pretrained(str(model_path), local_files_only=True)
        model = MusicgenForConditionalGeneration.from_pretrained(
            str(model_path),
            torch_dtype=torch.float16 if device == "cuda" else torch.float32,
            local_files_only=True,
        ).to(device)
        model.eval()
        inputs = processor(text=[prompt], padding=True, return_tensors="pt").to(device)
        remaining = max(1.0, min(float(args.duration), 120.0))
        chunks = []
        sample_rate = int(model.config.audio_encoder.sampling_rate)
        while remaining > 0.01:
            part = min(20.0, remaining)
            max_tokens = max(100, int(part * 50))
            with torch.inference_mode():
                values = model.generate(
                    **inputs,
                    do_sample=True,
                    guidance_scale=float(args.guidance),
                    max_new_tokens=max_tokens,
                    temperature=max(0.1, float(args.temperature)),
                )
            chunks.append(values[0, 0].detach().to("cpu", dtype=torch.float32))
            remaining -= part
        audio = torch.cat([item.unsqueeze(0) if item.ndim == 1 else item for item in chunks], dim=-1)
        audio = audio[:, : int(float(args.duration) * sample_rate)]

    if args.source:
        import torchaudio
        source, source_rate = torchaudio.load(args.source)
        if source_rate != sample_rate:
            source = torchaudio.functional.resample(source, source_rate, sample_rate)
        if source.shape[0] != audio.shape[0]:
            if source.shape[0] == 1:
                source = source.repeat(audio.shape[0], 1)
            elif audio.shape[0] == 1:
                audio = audio.repeat(source.shape[0], 1)
        if args.mode == "extend":
            split = max(0, min(source.shape[-1], int(args.start * sample_rate)))
            prefix = source[:, :split] if split else source
            audio = torch.cat([prefix, audio], dim=-1)
        elif args.mode == "edit":
            start = max(0, min(source.shape[-1], int(args.start * sample_rate)))
            end = max(start, min(source.shape[-1], int(args.end * sample_rate)))
            audio = torch.cat([source[:, :start], audio, source[:, end:]], dim=-1)
        elif args.mode == "cover":
            length = min(source.shape[-1], audio.shape[-1])
            audio = torch.cat([audio[:, :length] * 0.88 + source[:, :length] * 0.12, audio[:, length:]], dim=-1)
        audio = audio.clamp(-1, 1)

    save_pcm16(output_path, audio, sample_rate)
    del audio
    if device == "cuda":
        torch.cuda.empty_cache()
    emit({"ok": True, "output": str(output_path), "sample_rate": sample_rate, "model": model_id})
    return 0


def separate(args) -> int:
    offline_environment()
    import torch
    from demucs.api import Separator
    from demucs.audio import save_audio

    # Demucs checkpoints must already exist in the local torch cache. Never let
    # torch.hub fetch a missing checkpoint from the network.
    original_loader = torch.hub.load_state_dict_from_url
    def cached_only(url, *positional, **kwargs):
        filename = str(url).split("/")[-1].split("?")[0]
        cached = Path(torch.hub.get_dir()) / "checkpoints" / filename
        if not cached.is_file():
            raise RuntimeError(f"Demucs checkpoint is not cached locally: {cached}. No download was attempted.")
        return original_loader(url, *positional, **kwargs)
    torch.hub.load_state_dict_from_url = cached_only

    source = Path(args.input).resolve()
    output = Path(args.output_dir).resolve()
    if not source.is_file():
        raise RuntimeError("Input audio file does not exist.")
    output.mkdir(parents=True, exist_ok=True)
    device = get_device(torch, args.device)
    print(f"[Music Studio] Demucs separation starting on {device}.", flush=True)
    separator = Separator(model=args.demucs_model, device=device, progress=True)
    origin, stems = separator.separate_audio_file(str(source))
    if "vocals" not in stems:
        raise RuntimeError("The selected Demucs model did not return a vocals stem.")
    vocals = stems["vocals"]
    instrumental_parts = [value for name, value in stems.items() if name != "vocals"]
    if not instrumental_parts:
        raise RuntimeError("Demucs returned no instrumental stems.")
    instrumental = torch.stack(instrumental_parts).sum(dim=0).clamp(-1, 1)
    base = source.stem
    vocals_path = output / f"{base}_vocals.wav"
    instrumental_path = output / f"{base}_instrumental.wav"
    save_audio(vocals, str(vocals_path), samplerate=separator.samplerate)
    save_audio(instrumental, str(instrumental_path), samplerate=separator.samplerate)
    emit({"ok": True, "vocals": str(vocals_path), "instrumental": str(instrumental_path), "model": args.demucs_model})
    return 0


def main() -> int:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    gen = sub.add_parser("generate")
    gen.add_argument("--model", required=True)
    gen.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    gen.add_argument("--model-path", required=True)
    gen.add_argument("--output", required=True)
    gen.add_argument("--prompt", default="")
    gen.add_argument("--style", default="")
    gen.add_argument("--mood", default="")
    gen.add_argument("--tempo", default="")
    gen.add_argument("--negative", default="")
    gen.add_argument("--duration", type=float, default=20)
    gen.add_argument("--guidance", type=float, default=3)
    gen.add_argument("--temperature", type=float, default=1)
    gen.add_argument("--mode", choices=["text", "cover", "extend", "edit"], default="text")
    gen.add_argument("--source", default="")
    gen.add_argument("--start", type=float, default=0)
    gen.add_argument("--end", type=float, default=0)
    sep = sub.add_parser("separate")
    sep.add_argument("--input", required=True)
    sep.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    sep.add_argument("--output-dir", required=True)
    sep.add_argument("--demucs-model", default="htdemucs")
    args = parser.parse_args()
    try:
        return generate(args) if args.command == "generate" else separate(args)
    except Exception as error:
        print(f"[Music Studio] ERROR: {error}", file=sys.stderr, flush=True)
        traceback.print_exc()
        emit({"ok": False, "error": str(error)})
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
