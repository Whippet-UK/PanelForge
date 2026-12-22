import path from 'path';
import { registerCreativeAssetFile } from './creative-asset-services.ts';

export type GifMakerAssetRegistration = Awaited<ReturnType<typeof registerCreativeAssetFile>>;

/** Register a completed GIF Maker export without moving or rewriting its studio-owned file. */
export async function registerCompletedGifMakerExport(
  job: Record<string, unknown>,
  storageRoot: string,
  registerAsset: typeof registerCreativeAssetFile = registerCreativeAssetFile,
): Promise<GifMakerAssetRegistration | null> {
  const status = typeof job.status === 'string' ? job.status.toLowerCase() : '';
  if (status !== 'completed' && status !== 'done') return null;
  const outputUrl = typeof job.output_url === 'string' ? job.output_url : '';
  const outputMatch = new RegExp('^/storage/exports/([A-Za-z0-9._-]{1,180})$').exec(outputUrl);
  if (!outputMatch) return null;
  const fileName = outputMatch[1];
  const extension = path.extname(fileName).toLowerCase();
  const mediaFamily = ['.gif', '.webp', '.apng'].includes(extension)
    ? 'image'
    : ['.mp4', '.webm', '.mov'].includes(extension)
      ? 'video'
      : null;
  if (!mediaFamily) return null;
  const exportRoot = path.resolve(storageRoot, 'exports');
  const outputPath = path.resolve(exportRoot, fileName);
  const relativePath = path.relative(exportRoot, outputPath);
  if (!relativePath || relativePath === '..' || relativePath.startsWith('..' + path.sep) || path.isAbsolute(relativePath)) return null;
  const jobId = typeof job.id === 'string' ? job.id.slice(0, 120) : 'unknown';
  const projectId = typeof job.project_id === 'string' ? job.project_id.slice(0, 120) : undefined;
  return registerAsset(outputPath, storageRoot, {
    name: 'GIF Maker ' + extension.slice(1).toUpperCase() + ' export ' + jobId.slice(0, 8),
    mediaFamily,
    origin: 'generated',
    source: { studio: 'gif-maker', jobId, ...(projectId ? { projectId } : {}), operation: 'export' },
    licensing: {
      status: 'unverified',
      warning: 'Review generated content, source media and model licences before redistribution or commercial use.',
    },
    originalFileName: fileName,
  });
}
