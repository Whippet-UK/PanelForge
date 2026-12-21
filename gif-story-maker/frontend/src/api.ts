import type {
  BackendHealth,
  ComfySystemStats,
  ComfyUiCatalog,
  ComfyUiGenerationSettings,
  CompressionPreviewResult,
  ExportFormat,
  MediaAnalysisResult,
  ProjectSummary,
  RenderJob,
  StoryPanel,
  StoryProject,
  TargetSizePlan,
  LocalAiHealth,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { detail?: string; error?: string };
    throw new Error(body.detail || body.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export function createGifStoryApi(apiBase = '/api') {
  const base = apiBase.replace(/\/$/, '');

  return {
    getHealth: () => requestJson<BackendHealth>(`${base}/health`, { cache: 'no-store' }),

    listProjects: () =>
      requestJson<{ projects: ProjectSummary[]; active?: StoryProject }>(`${base}/projects`, { cache: 'no-store' }),

    createProject: (title: string) =>
      requestJson<StoryProject>(`${base}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      }),

    getProject: (projectId: string) =>
      requestJson<StoryProject>(`${base}/projects/${encodeURIComponent(projectId)}`, { cache: 'no-store' }),

    saveProject: (projectId: string, project: StoryProject) =>
      requestJson<StoryProject>(`${base}/projects/${encodeURIComponent(projectId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      }),

    createSnapshot: (projectId: string, label: string) =>
      requestJson<{ id: string; project_id: string; label: string; created_at: number }>(
        `${base}/projects/${encodeURIComponent(projectId)}/snapshots`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label }),
        },
      ),

    restoreSnapshot: (projectId: string, snapshotId: string) =>
      requestJson<StoryProject>(
        `${base}/projects/${encodeURIComponent(projectId)}/snapshots/${encodeURIComponent(snapshotId)}/restore`,
        { method: 'POST' },
      ),

    uploadMedia: async (
      file: File,
      options: { projectId?: string; splitScenes?: boolean; sceneThreshold?: number } = {},
    ) => {
      const form = new FormData();
      form.append('file', file);
      if (options.projectId) form.append('project_id', options.projectId);
      form.append('split_scenes', String(Boolean(options.splitScenes)));
      form.append('scene_threshold', String(options.sceneThreshold ?? 0.28));
      return requestJson<{ asset: Record<string, unknown>; panels: Partial<StoryPanel>[] }>(
        `${base}/media/upload`,
        { method: 'POST', body: form },
      );
    },

    batchStoryboard: (payload: {
      script: string;
      seed: number;
      width: number;
      height: number;
      generate_frames: boolean;
      comfy_settings?: ComfyUiGenerationSettings;
    }) =>
      requestJson<{ panels: Partial<StoryPanel>[] }>(`${base}/ai/batch-storyboard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),

    continuePanel: (payload: {
      prompt: string;
      prev_prompt: string;
      prev_frame_url: string;
      ref_image_url: string;
      seed: number;
      panel_index: number;
      width: number;
      height: number;
      comfy_settings?: ComfyUiGenerationSettings;
    }) =>
      requestJson<Partial<StoryPanel>>(`${base}/ai/continue-panel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),

    getCompressionPreview: (payload: {
      source_url: string;
      panel_id: string;
      width: number;
      height: number;
      colors: number;
      dither: string;
      palette_mode: string;
      lossy_level: number;
    }) =>
      requestJson<CompressionPreviewResult>(`${base}/preview/compression`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),

    analyzeMedia: (sourceUrl: string) =>
      requestJson<MediaAnalysisResult>(`${base}/media/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_url: sourceUrl }),
      }),

    calculateTargetSize: (payload: {
      duration_sec: number;
      target_mb: number;
      format: ExportFormat;
      width: number;
      height: number;
      fps: number;
      colors: number;
    }) =>
      requestJson<TargetSizePlan>(`${base}/export/calculate-target`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),

    startExport: (
      projectId: string,
      payload: { format: ExportFormat; width?: number; height?: number; target_size_mb?: number | null },
    ) =>
      requestJson<RenderJob>(`${base}/projects/${encodeURIComponent(projectId)}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),

    getJob: (jobId: string) =>
      requestJson<RenderJob>(`${base}/export/jobs/${encodeURIComponent(jobId)}`, { cache: 'no-store' }),

    pauseJob: (jobId: string) =>
      requestJson<{ ok: boolean; job: RenderJob }>(`${base}/export/jobs/${encodeURIComponent(jobId)}/pause`, {
        method: 'POST',
      }),

    resumeJob: (jobId: string) =>
      requestJson<{ ok: boolean; job: RenderJob }>(`${base}/export/jobs/${encodeURIComponent(jobId)}/resume`, {
        method: 'POST',
      }),

    cancelJob: (jobId: string) =>
      requestJson<{ ok: boolean; job: RenderJob }>(`${base}/export/jobs/${encodeURIComponent(jobId)}/cancel`, {
        method: 'POST',
      }),

    getServicesStatus: () =>
      requestJson<{
        ok: boolean;
        comfyui_url: string;
        comfyui_online: boolean;
        comfyui_error?: string | null;
        comfyui_dir?: string | null;
        comfyui_main?: string | null;
        comfyui_start_bat?: string | null;
        comfyui_managed_pid?: number | null;
        python_bin: string;
        bridge_ok: boolean;
        bridge_error?: string | null;
        ai?: LocalAiHealth | null;
      }>(`${base}/services/status`, { cache: 'no-store' }),

    startServices: () =>
      requestJson<{
        started: boolean;
        already_running: boolean;
        online: boolean;
        message: string;
        comfyui_url: string;
        pid: number | null;
        ai?: LocalAiHealth | null;
        error?: string;
      }>(`${base}/services/start`, { method: 'POST' }),

    stopServices: () =>
      requestJson<{ ok: boolean; stopped: boolean; message: string }>(`${base}/services/stop`, { method: 'POST' }),

    getComfyModels: () => requestJson<ComfyUiCatalog>(`${base}/comfyui/models`, { cache: 'no-store' }),

    freeComfyVram: () =>
      requestJson<{ ok: boolean; purged: boolean; message?: string }>(`${base}/comfyui/free`, { method: 'POST' }),

    getComfyStats: () => requestJson<ComfySystemStats>(`${base}/comfyui/stats`, { cache: 'no-store' }),

    stitchAudio: (form: FormData) =>
      requestJson<{ ok: boolean; output_url: string; output_bytes: number; output_path?: string }>(
        `${base}/media/stitch-audio`,
        { method: 'POST', body: form },
      ),

    interruptGeneration: () =>
      requestJson<{ ok: boolean; interrupted: boolean }>(`${base}/services/interrupt`, { method: 'POST' }),

    resetLiveRun: () =>
      requestJson<{ ok: boolean; state?: unknown }>(`${base}/live/reset`, { method: 'POST' }),
  };
}
