import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';

export interface CreativeCapability {
  id: string;
  purpose: string;
  outputs: readonly string[];
  accepts: readonly CreativeAssetMediaFamily[];
  operations: readonly string[];
  resource: 'low' | 'moderate' | 'high';
  availability: 'implemented' | 'deferred';
  permission: 'project-write' | 'user-review';
  notes: string;
}

export const CREATIVE_CAPABILITIES: readonly CreativeCapability[] = [
  { id: 'website-draft', purpose: 'Original static website draft', outputs: ['html', 'css', 'zip'], accepts: ['image', 'animation', 'audio', 'music', 'video'], operations: ['draft', 'preview', 'export'], resource: 'low', availability: 'implemented', permission: 'user-review', notes: 'Review copy and asset rights before publishing.' },
  { id: 'music-studio', purpose: 'Music generation and editing', outputs: ['audio'], accepts: ['audio', 'music'], operations: ['music'], resource: 'high', availability: 'implemented', permission: 'user-review', notes: 'Requires the configured local music engine.' },
  { id: 'audio-deck', purpose: 'Narration and multitrack audio', outputs: ['audio'], accepts: ['audio', 'music'], operations: ['narration', 'voiceover', 'mix'], resource: 'moderate', availability: 'implemented', permission: 'user-review', notes: 'Local speech engine availability must be checked.' },
  { id: 'render-studio', purpose: 'Image generation', outputs: ['image'], accepts: ['image'], operations: ['image'], resource: 'high', availability: 'implemented', permission: 'user-review', notes: 'Requires the configured local image engine.' },
  { id: 'blender', purpose: '3D asset production', outputs: ['glb', 'png'], accepts: ['image'], operations: ['3d', 'model'], resource: 'high', availability: 'implemented', permission: 'user-review', notes: 'Fixed sphere preset only; requires configured BLENDER_PATH. General operation plans remain pending.' },
  { id: 'game-builder', purpose: 'Game project generation', outputs: ['html', 'javascript'], accepts: ['image', 'audio', 'music'], operations: ['game'], resource: 'moderate', availability: 'deferred', permission: 'user-review', notes: 'Dedicated workflow not yet available.' },
  { id: 'video-studio', purpose: 'Video production', outputs: ['video'], accepts: ['video', 'image', 'audio'], operations: ['video'], resource: 'high', availability: 'deferred', permission: 'user-review', notes: 'On standby pending hardware review.' },
];

export function findCreativeCapabilities(operation: string): CreativeCapability[] {
  const key = operation.trim().toLowerCase();
  return CREATIVE_CAPABILITIES.filter(c => c.operations.includes(key));
}

/** Suggest routes only. No tool execution or permission is implied. */
export function planCreativeRequest(request: string): CreativeCapability[] {
  const rules: Array<[RegExp, string]> = [
    [/\b(website|web page|webpage|landing page)\b/i, 'draft'],
    [/\b(music|song|soundtrack)\b/i, 'music'],
    [/\b(narration|audiobook|voiceover|voice-over)\b/i, 'narration'],
    [/\b(mix|multitrack)\b/i, 'mix'],
    [/\b(image|illustration|picture)\b/i, 'image'],
    [/\b(3d model|blender|glb)\b/i, '3d'],
    [/\b(game|platformer)\b/i, 'game'],
    [/\b(video|movie)\b/i, 'video'],
  ];
  const ids = new Set<string>();
  const result: CreativeCapability[] = [];
  for (const [pattern, operation] of rules) {
    if (!pattern.test(request)) continue;
    for (const capability of findCreativeCapabilities(operation)) {
      if (!ids.has(capability.id)) { ids.add(capability.id); result.push(capability); }
    }
  }
  return result;
}
