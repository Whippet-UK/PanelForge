/**
 * Shared patch logic for the GIF Story services. Used by:
 *   - server.ts (bootstrap)                  -> patches the downloaded known-good server.ts
 *   - scripts/apply-gif-story-services.mjs   -> same thing from the command line
 * The real logic lives in gif-story-services.ts; the patch only wires it in.
 */
export const GOOD_SERVER_SHA = '4574114f707d2e0a0c048f69f5f572b0ae987f13';

export function alreadyPatched(src) {
  return src.includes('registerGifStoryServices');
}

export function applyServerPatch(base) {
  if (alreadyPatched(base)) return base;
  let out = base;

  // 1) import the services module (next to the scraper import)
  const importLine = "import { registerGifStoryServices } from './gif-story-services.ts';";
  const scraperImport = /^import .*from '\.\/scraper\.ts';\r?$/m.exec(out);
  if (!scraperImport) throw new Error("Could not find the './scraper.ts' import to anchor on.");
  const at = scraperImport.index + scraperImport[0].length;
  out = out.slice(0, at) + '\n' + importLine + out.slice(at);

  // 2) Windows-safe python resolver + use it for the bridge
  const anchor =
    "  const gifBridgeCliPath = path.join(gifMakerRoot, 'backend', 'bridge_cli.py');\n  const activeGifExportProcs = new Map<string, ChildProcess>();";
  if (!out.includes(anchor)) throw new Error('GIF bridge anchor not found in server.ts');
  const helper = [
    '',
    '  /* === GIF_STORY_SERVICES_APPLIED === */',
    '  const resolvePythonBin = (): string => {',
    "    const fromEnv = (process.env.PYTHON_BIN || process.env.GIF_STORY_PYTHON || '').trim();",
    '    if (fromEnv) return fromEnv;',
    "    return process.platform === 'win32' ? 'python' : 'python3';",
    '  };',
  ].join('\n');
  out = out.replace(anchor, anchor + helper);
  out = out.split("spawn('python3', [gifBridgeCliPath, action], {").join('spawn(resolvePythonBin(), [gifBridgeCliPath, action], {');
  out = out.split("spawn('python3', [gifBridgeCliPath, 'run_export_job'], {").join('spawn(resolvePythonBin(), [gifBridgeCliPath, \'run_export_job\'], {');

  // 3) video panels take much longer than stills: raise the bridge timeouts
  out = out.split("runGifBridge('continue_panel', req.body || {}, 180000)").join("runGifBridge('continue_panel', req.body || {}, 900000)");
  out = out.split("runGifBridge('batch_storyboard', req.body || {}, 180000)").join("runGifBridge('batch_storyboard', req.body || {}, 3600000)");

  // 4) register start/stop/interrupt + live stream routes
  const cancel = "  app.post('/api/gif-story/export/jobs/:jobId/cancel', async (req, res) => {";
  if (!out.includes(cancel)) throw new Error('cancel route anchor not found in server.ts');
  const register = [
    '  registerGifStoryServices(app, {',
    '    runGifBridge,',
    '    appendDebugLog,',
    '    resolvePythonBin,',
    '    isLocalRequest,',
    '    port: PORT,',
    '  });',
    '',
    '',
  ].join('\n');
  out = out.replace(cancel, register + cancel);
  return out;
}
