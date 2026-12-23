/**
 * Zero-dependency Audio-Reactive Physics Bridge.
 * Computes real FFT frequency bands (sub-bass, bass, mid, treble) + RMS envelope
 * from mono 44.1 kHz float32 PCM frames extracted via FFmpeg.
 */

export interface AudioReactiveFrameFeatures {
  subBass: number; // 20..60 Hz (0..1)
  bass: number;    // 60..250 Hz (0..1)
  mid: number;     // 250..2000 Hz (0..1)
  treble: number;  // 2000..12000 Hz (0..1)
  rms: number;     // overall amplitude envelope (0..1)
}

export const ZERO_AUDIO_FEATURES: AudioReactiveFrameFeatures = {
  subBass: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  rms: 0,
};

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** In-place iterative radix-2 Cooley-Tukey FFT. */
function fftInPlace(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const theta = (-2 * Math.PI) / size;
    const wStepR = Math.cos(theta);
    const wStepI = Math.sin(theta);
    for (let start = 0; start < n; start += size) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const i0 = start + k;
        const i1 = i0 + half;
        const tr = wr * re[i1] - wi * im[i1];
        const ti = wr * im[i1] + wi * re[i1];
        re[i1] = re[i0] - tr;
        im[i1] = im[i0] - ti;
        re[i0] += tr;
        im[i0] += ti;
        const nwr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nwr;
      }
    }
  }
}

/**
 * Computes per-frame normalized FFT band envelopes from raw mono float32 PCM samples.
 */
export function computeAudioReactiveFrames(
  pcmSamples: Float32Array,
  sampleRate: number,
  fps: number,
  totalFrames: number,
): AudioReactiveFrameFeatures[] {
  const safeRate = Math.max(8000, sampleRate);
  const safeFps = Math.max(1, fps);
  const winLen = Math.max(256, Math.round(safeRate / safeFps));
  const fftSize = Math.min(4096, Math.max(512, nextPow2(winLen)));
  const hann = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const binHz = safeRate / fftSize;

  const rawFrames: AudioReactiveFrameFeatures[] = [];
  let maxSub = 0.0001;
  let maxBass = 0.0001;
  let maxMid = 0.0001;
  let maxTreble = 0.0001;
  let maxRms = 0.0001;

  for (let f = 0; f < totalFrames; f++) {
    const start = Math.floor((f * safeRate) / safeFps);
    re.fill(0);
    im.fill(0);
    let sumSq = 0;
    let count = 0;
    const avail = Math.max(0, Math.min(fftSize, pcmSamples.length - start));
    const isShortTail = avail > 1 && avail < fftSize;
    for (let i = 0; i < avail; i++) {
      const sample = pcmSamples[start + i];
      const w = isShortTail ? 0.5 * (1 - Math.cos((2 * Math.PI * i) / (avail - 1))) : hann[i];
      re[i] = sample * w;
      if (i < winLen) {
        sumSq += sample * sample;
        count++;
      }
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    fftInPlace(re, im);

    let subSum = 0;
    let subN = 0;
    let bassSum = 0;
    let bassN = 0;
    let midSum = 0;
    let midN = 0;
    let trebSum = 0;
    let trebN = 0;

    const half = fftSize >> 1;
    for (let b = 1; b < half; b++) {
      const freq = b * binHz;
      if (freq > 12000) break;
      const mag = Math.hypot(re[b], im[b]);
      if (freq >= 20 && freq < 60) {
        subSum += mag;
        subN++;
      } else if (freq >= 60 && freq < 250) {
        bassSum += mag;
        bassN++;
      } else if (freq >= 250 && freq < 2000) {
        midSum += mag;
        midN++;
      } else if (freq >= 2000 && freq <= 12000) {
        trebSum += mag;
        trebN++;
      }
    }

    const subBass = subN > 0 ? subSum / subN : 0;
    const bass = bassN > 0 ? bassSum / bassN : 0;
    const mid = midN > 0 ? midSum / midN : 0;
    const treble = trebN > 0 ? trebSum / trebN : 0;
    if (subBass > maxSub) maxSub = subBass;
    if (bass > maxBass) maxBass = bass;
    if (mid > maxMid) maxMid = mid;
    if (treble > maxTreble) maxTreble = treble;
    if (rms > maxRms) maxRms = rms;

    rawFrames.push({ subBass, bass, mid, treble, rms });
  }

  // Smooth exponential attack/release + normalize to [0, 1]
  let prevSub = 0;
  let prevBass = 0;
  let prevMid = 0;
  let prevTreb = 0;
  let prevRms = 0;

  return rawFrames.map((r) => {
    const smooth = (curr: number, prev: number) => (curr > prev ? curr * 0.72 + prev * 0.28 : curr * 0.35 + prev * 0.65);
    prevSub = smooth(Math.min(1, r.subBass / maxSub), prevSub);
    prevBass = smooth(Math.min(1, r.bass / maxBass), prevBass);
    prevMid = smooth(Math.min(1, r.mid / maxMid), prevMid);
    prevTreb = smooth(Math.min(1, r.treble / maxTreble), prevTreb);
    prevRms = smooth(Math.min(1, r.rms / maxRms), prevRms);
    return {
      subBass: prevSub,
      bass: prevBass,
      mid: prevMid,
      treble: prevTreb,
      rms: prevRms,
    };
  });
}
