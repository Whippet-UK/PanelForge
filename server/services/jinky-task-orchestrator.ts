import './jinky-creative-capabilities.ts';
import { getRegisteredCreativeCapability, type CapabilityPermission, type CreativeCapability } from './jinky-capability-registry.ts';
import type { CreativeAssetReference } from '../../src/types/creativeAssets.ts';

export const MAX_JINKY_TASK_PLAN_NODES = 12;
export const MAX_JINKY_TASK_PLAN_JSON_CHARS = 16_000;

export interface JinkyTaskPlanNode {
  id: string;
  capabilityId: string;
  operation: string;
  purpose: string;
  dependsOn: string[];
  inputAssets: CreativeAssetReference[];
  outputFormats: string[];
  inputs: Record<string, unknown>;
}

export interface JinkyTaskPlan {
  schemaVersion: 1;
  summary: string;
  nodes: JinkyTaskPlanNode[];
}

export interface JinkyTaskPlanApproval {
  nodeId: string;
  capabilityId: string;
  permission: Exclude<CapabilityPermission, 'read'>;
}

export interface JinkyTaskPlanPreview {
  ok: true;
  plan: JinkyTaskPlan;
  executionOrder: string[];
  approvalsRequired: JinkyTaskPlanApproval[];
  warnings: string[];
  declaredPeakDemand: {
    estimatedRamMb: number | null;
    estimatedVramMb: number | null;
    exclusiveGpu: boolean;
    sequentialOnly: true;
  };
}

export interface JinkyTaskPlanRejection {
  ok: false;
  errors: string[];
}

const PLAN_KEYS = new Set(['schemaVersion', 'summary', 'nodes']);
const NODE_KEYS = new Set(['id', 'capabilityId', 'operation', 'purpose', 'dependsOn', 'inputAssets', 'outputFormats', 'inputs']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function onlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every(key => allowed.has(key));
}

/** Parse a bounded JSON task plan. The model output is data, never executable code. */
export function parseJinkyTaskPlan(raw: string): unknown {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Planner returned no task plan.');
  if (raw.length > MAX_JINKY_TASK_PLAN_JSON_CHARS) throw new Error('Task plan exceeded the size limit.');
  const cleaned = raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  let parsed: unknown;
  try { parsed = JSON.parse(cleaned); }
  catch { throw new Error('Planner response was not valid JSON.'); }
  return parsed;
}

function isSafeTaskInputValue(value: unknown, depth = 0): boolean {
  if (depth > 4) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= 6000;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 12 && value.every(item => isSafeTaskInputValue(item, depth + 1));
  if (!isRecord(value) || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) return false;
  const keys = Object.keys(value);
  return keys.length <= 24 && keys.every(key =>
    /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(key) &&
    !['__proto__', 'prototype', 'constructor'].includes(key) &&
    isSafeTaskInputValue(value[key], depth + 1)
  );
}

function topologicalOrder(nodes: JinkyTaskPlanNode[]): string[] | null {
  const byId = new Map<string, JinkyTaskPlanNode>(nodes.map(node => [node.id, node] as const));
  const indegree = new Map<string, number>(nodes.map(node => [node.id, node.dependsOn.length] as const));
  const dependants = new Map<string, string[]>();
  for (const node of nodes) {
    for (const dependency of node.dependsOn) {
      const next = dependants.get(dependency) ?? [];
      next.push(node.id);
      dependants.set(dependency, next);
    }
  }
  const ready = nodes.filter(node => indegree.get(node.id) === 0).map(node => node.id);
  const ordered: string[] = [];
  while (ready.length) {
    const id = ready.shift()!;
    ordered.push(id);
    for (const dependant of dependants.get(id) ?? []) {
      const remaining = (indegree.get(dependant) ?? 0) - 1;
      indegree.set(dependant, remaining);
      if (remaining === 0) ready.push(dependant);
    }
  }
  return ordered.length === byId.size ? ordered : null;
}

/**
 * Validate a proposed task graph against registered capability metadata.
 * This creates a reviewable plan only: it does not probe engines, grant permissions,
 * reserve resources, call studio services, or execute any node.
 */
export function validateJinkyTaskPlan(value: unknown): JinkyTaskPlanPreview | JinkyTaskPlanRejection {
  const errors: string[] = [];
  if (!isRecord(value) || !onlyKeys(value, PLAN_KEYS)) return { ok: false, errors: ['Task plan must be an object containing only schemaVersion, summary and nodes.'] };
  if (value.schemaVersion !== 1) errors.push('Unsupported task plan schema version.');
  if (typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > 500) errors.push('Task plan summary must contain 1–500 characters.');
  if (!Array.isArray(value.nodes) || value.nodes.length < 1 || value.nodes.length > MAX_JINKY_TASK_PLAN_NODES) {
    errors.push(`Task plan must contain 1–${MAX_JINKY_TASK_PLAN_NODES} nodes.`);
  }
  if (errors.length) return { ok: false, errors };

  const nodes: JinkyTaskPlanNode[] = [];
  const ids = new Set<string>();
  for (let index = 0; index < (value.nodes as unknown[]).length; index++) {
    const candidate = (value.nodes as unknown[])[index];
    if (!isRecord(candidate) || !onlyKeys(candidate, NODE_KEYS)) {
      errors.push(`Node ${index + 1} contains unsupported fields or is not an object.`);
      continue;
    }
    const { id, capabilityId, operation, purpose } = candidate;
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(id)) errors.push(`Node ${index + 1} has an invalid ID.`);
    else if (ids.has(id)) errors.push(`Duplicate task node ID: ${id}.`);
    else ids.add(id);
    if (typeof capabilityId !== 'string' || capabilityId.length > 80) errors.push(`Node ${index + 1} has an invalid capability ID.`);
    if (typeof operation !== 'string' || !operation.trim() || operation.length > 80) errors.push(`Node ${index + 1} has an invalid operation.`);
    if (typeof purpose !== 'string' || !purpose.trim() || purpose.length > 300) errors.push(`Node ${index + 1} has an invalid purpose.`);
    const dependsOn = candidate.dependsOn === undefined ? [] : candidate.dependsOn;
    if (!Array.isArray(dependsOn) || dependsOn.length > MAX_JINKY_TASK_PLAN_NODES || dependsOn.some(item => typeof item !== 'string')) {
      errors.push(`Node ${index + 1} has invalid dependencies.`);
    }
    const inputAssets = candidate.inputAssets === undefined ? [] : candidate.inputAssets;
    const validInputAssets = Array.isArray(inputAssets) && inputAssets.length <= 12 && inputAssets.every(ref =>
      isRecord(ref) && onlyKeys(ref, new Set(['assetId', 'version'])) &&
      typeof ref.assetId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(ref.assetId) &&
      Number.isSafeInteger(ref.version) && (ref.version as number) >= 1
    );
    if (!validInputAssets) errors.push(`Node ${index + 1} has invalid exact-version asset references.`);
    const outputFormats = candidate.outputFormats === undefined ? [] : candidate.outputFormats;
    const inputs = candidate.inputs === undefined ? {} : candidate.inputs;
    const validInputs = isRecord(inputs) && isSafeTaskInputValue(inputs) && JSON.stringify(inputs).length <= 8000;
    if (!validInputs) errors.push(`Node ${index + 1} has invalid or oversized operation inputs.`);
    const validOutputFormats = Array.isArray(outputFormats) && outputFormats.length <= 12 &&
      outputFormats.every(item => typeof item === 'string' && /^[a-z0-9][a-z0-9.+_-]{0,39}$/i.test(item));
    if (!validOutputFormats) errors.push(`Node ${index + 1} has invalid output formats.`);
    const validDependencies = Array.isArray(dependsOn) && dependsOn.length <= MAX_JINKY_TASK_PLAN_NODES &&
      dependsOn.every(item => typeof item === 'string');
    if (typeof id === 'string' && typeof capabilityId === 'string' && typeof operation === 'string' && typeof purpose === 'string' &&
        validDependencies && validInputAssets && validOutputFormats && validInputs) {
      nodes.push({
        id, capabilityId, operation: operation.trim().toLowerCase(), purpose: purpose.trim(),
        dependsOn: [...(dependsOn as string[])],
        inputAssets: (inputAssets as CreativeAssetReference[]).map(ref => ({ assetId: ref.assetId, version: ref.version })),
        outputFormats: (outputFormats as string[]).map(item => item.toLowerCase()),
        inputs: JSON.parse(JSON.stringify(inputs)) as Record<string, unknown>,
      });
    }
  }
  if (errors.length) return { ok: false, errors };

  const byId = new Map<string, JinkyTaskPlanNode>(nodes.map(node => [node.id, node] as const));
  for (const node of nodes) {
    if (new Set(node.dependsOn).size !== node.dependsOn.length) errors.push(`Node ${node.id} contains duplicate dependencies.`);
    for (const dependency of node.dependsOn) {
      if (dependency === node.id) errors.push(`Node ${node.id} cannot depend on itself.`);
      else if (!byId.has(dependency)) errors.push(`Node ${node.id} references missing dependency ${dependency}.`);
    }
  }
  if (errors.length) return { ok: false, errors };

  const approvalsRequired: JinkyTaskPlanApproval[] = [];
  const warnings: string[] = [];
  let estimatedRamMb = 0;
  let estimatedVramMb = 0;
  let hasRamEstimate = false;
  let hasVramEstimate = false;
  let exclusiveGpu = false;

  for (const node of nodes) {
    const capability: CreativeCapability | null = getRegisteredCreativeCapability(node.capabilityId);
    if (!capability) { errors.push(`Node ${node.id} references unregistered capability ${node.capabilityId}.`); continue; }
    if (capability.availability === 'deferred') { errors.push(`Node ${node.id} selects deferred capability ${capability.id}.`); continue; }
    if (!capability.operations.includes(node.operation)) errors.push(`Capability ${capability.id} does not support operation ${node.operation}.`);
    for (const format of node.outputFormats) {
      if (!capability.outputs.some(output => output.toLowerCase() === format)) errors.push(`Capability ${capability.id} does not declare output format ${format}.`);
    }
    if (!capability.resourceDemand.canRunSequentially) errors.push(`Capability ${capability.id} cannot be included in a sequential-only plan.`);
    if (capability.availability === 'partial') warnings.push(`Capability ${capability.id} is only partially implemented.`);
    warnings.push(capability.healthCheck
      ? `Capability ${capability.id} has a health probe, but plan validation does not execute it.`
      : `Capability ${capability.id} has no live health probe; availability is unknown.`);
    if (capability.permission !== 'read') approvalsRequired.push({ nodeId: node.id, capabilityId: capability.id, permission: capability.permission });
    if (capability.resourceDemand.estimatedRamMb !== undefined) {
      if (!Number.isFinite(capability.resourceDemand.estimatedRamMb) || capability.resourceDemand.estimatedRamMb < 0) {
        errors.push(`Capability ${capability.id} has invalid RAM demand metadata.`);
      } else {
        hasRamEstimate = true;
        estimatedRamMb = Math.max(estimatedRamMb, capability.resourceDemand.estimatedRamMb);
      }
    }
    if (capability.resourceDemand.estimatedVramMb !== undefined) {
      if (!Number.isFinite(capability.resourceDemand.estimatedVramMb) || capability.resourceDemand.estimatedVramMb < 0) {
        errors.push(`Capability ${capability.id} has invalid VRAM demand metadata.`);
      } else {
        hasVramEstimate = true;
        estimatedVramMb = Math.max(estimatedVramMb, capability.resourceDemand.estimatedVramMb);
      }
    }
    exclusiveGpu ||= capability.resourceDemand.exclusiveGpu === true;
  }
  if (errors.length) return { ok: false, errors };

  const executionOrder = topologicalOrder(nodes);
  if (!executionOrder) return { ok: false, errors: ['Task plan contains a dependency cycle.'] };
  return {
    ok: true,
    plan: { schemaVersion: 1, summary: (value.summary as string).trim(), nodes },
    executionOrder,
    approvalsRequired,
    warnings: [...new Set(warnings)],
    declaredPeakDemand: {
      estimatedRamMb: hasRamEstimate ? estimatedRamMb : null,
      estimatedVramMb: hasVramEstimate ? estimatedVramMb : null,
      exclusiveGpu,
      sequentialOnly: true,
    },
  };
}

export interface JinkyDagProposalNodeReadiness {
  nodeId: string;
  capabilityId: string;
  operation: string;
  dependsOn: string[];
  executorRegistered: boolean;
  permission: CapabilityPermission;
  availability: CreativeCapability['availability'];
}

export interface JinkyDagProposalResult {
  ok: boolean;
  prompt: string;
  clauses: string[];
  unmatchedClauses: string[];
  preview: JinkyTaskPlanPreview | null;
  errors: string[];
  nodeReadiness: JinkyDagProposalNodeReadiness[];
  allExecutorsRegistered: boolean;
  autoExecutes: false;
}

interface DagClauseRule {
  match: RegExp;
  idPrefix: string;
  capabilityId: string;
  operation: string;
  purpose: string;
  outputFormats: string[];
  buildInputs?: (clause: string) => Record<string, unknown>;
}

const DAG_CLAUSE_RULES: readonly DagClauseRule[] = [
  { match: /\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram)\b/i, idPrefix: 'image-status', capabilityId: 'image-studio-read', operation: 'inspect-status', purpose: 'Check Image Studio (ComfyUI) live status.', outputFormats: ['status'] },
  { match: /\b(render studio|sd webui forge|forge)\b.*\b(status|health|models?|checkpoints?|samplers?|loras?)\b/i, idPrefix: 'render-status', capabilityId: 'render-studio-read', operation: 'inspect-status', purpose: 'Check Render Studio (Forge) live status.', outputFormats: ['status'] },
  { match: /\b(gif story|gif-story|gif maker)\b.*\b(projects?|list|index)\b|\b(list|show|index)\b.*\b(gif story|gif-story|gif maker)\b.*\bprojects?\b/i, idPrefix: 'gif-projects', capabilityId: 'gif-story-read', operation: 'gif-story-project-index', purpose: 'List GIF Story projects.', outputFormats: ['project-index'] },
  { match: /\b(gif story|gif-story|gif maker)\b.*\b(status|health|services?)\b/i, idPrefix: 'gif-status', capabilityId: 'gif-story-read', operation: 'gif-story-status', purpose: 'Check GIF Story service health.', outputFormats: ['status'] },
  { match: /\b(music studio|ace[- ]?step)\b.*\b(tracks?|library)\b/i, idPrefix: 'music-tracks', capabilityId: 'music-studio-read', operation: 'inspect-tracks', purpose: 'Inspect Music Studio track library.', outputFormats: ['track-inventory'] },
  { match: /\b(music studio|ace[- ]?step)\b.*\b(engines?|musicgen|demucs|cached)\b/i, idPrefix: 'music-engines', capabilityId: 'music-studio-read', operation: 'inspect-engines', purpose: 'Inspect cached Music Studio engines.', outputFormats: ['model-inventory'] },
  { match: /\b(music studio|ace[- ]?step)\b.*\b(status|health|models?)\b/i, idPrefix: 'music-status', capabilityId: 'music-studio-read', operation: 'inspect-status', purpose: 'Check Music Studio live status.', outputFormats: ['status'] },
  { match: /\b(stream ?inject|stream-inject)\b.*\b(projects?|list|index)\b/i, idPrefix: 'stream-projects', capabilityId: 'stream-inject-read', operation: 'stream-inject-projects', purpose: 'List StreamInject projects.', outputFormats: ['project-index'] },
  { match: /\b(stream ?inject|stream-inject)\b.*\b(status|health|ffmpeg|encoders?)\b/i, idPrefix: 'stream-status', capabilityId: 'stream-inject-read', operation: 'stream-inject-status', purpose: 'Check StreamInject FFmpeg readiness.', outputFormats: ['status'] },
  { match: /\b(blender)\b.*\b(status|health|available|installed)\b/i, idPrefix: 'blender-status', capabilityId: 'blender-read', operation: 'inspect-status', purpose: 'Check Blender executable status.', outputFormats: ['status'] },
  { match: /\b(creative assets?|shared assets?)\b.*\b(verify|integrity|sha[- ]?256|checksum)\b/i, idPrefix: 'verify-assets', capabilityId: 'creative-asset-read', operation: 'verify-asset', purpose: 'Verify registered shared asset integrity.', outputFormats: ['verification'] },
  { match: /\b(creative assets?|shared assets?|asset registry)\b.*\b(list|show|inspect|inventory|index)\b/i, idPrefix: 'list-assets', capabilityId: 'creative-asset-read', operation: 'inspect-assets', purpose: 'Inspect registered shared assets.', outputFormats: ['asset-reference'] },
  { match: /\b(audio ?deck)\b.*\b(recovery|backup)\b/i, idPrefix: 'audio-recovery', capabilityId: 'audio-deck-read', operation: 'recovery-status', purpose: 'Check AudioDeck recovery status.', outputFormats: ['recovery-status'] },
  { match: /\b(audio ?deck)\b.*\b(projects?|list|index)\b/i, idPrefix: 'audio-projects', capabilityId: 'audio-deck-read', operation: 'project-index', purpose: 'List AudioDeck projects.', outputFormats: ['project-index'] },
  { match: /\b(audio ?deck)\b.*\b(outline|structure)\b/i, idPrefix: 'audio-outline', capabilityId: 'audio-deck-read', operation: 'project-outline', purpose: 'Inspect AudioDeck project outline.', outputFormats: ['project-outline'] },
  { match: /\b(audio ?deck)\b.*\b(summary|status|health)\b/i, idPrefix: 'audio-status', capabilityId: 'audio-deck-read', operation: 'project-summary', purpose: 'Check AudioDeck project summary.', outputFormats: ['project-summary'] },
  { match: /\b(render studio|sd webui forge|forge)\b.*\b(switch|change|set|load)\b.*\b(model|checkpoint)\b|\b(switch|change|set|load)\b.*\b(model|checkpoint)\b.*\b(render studio|sd webui forge|forge)\b/i, idPrefix: 'render-set-model', capabilityId: 'render-studio', operation: 'set-model', purpose: 'Switch the active checkpoint in Render Studio (Forge).', outputFormats: ['status'] },
  { match: /\b(render studio|sd webui forge|forge)\b.*\b(inpaint|masked edit)\b|\b(inpaint|masked edit)\b.*\b(render studio|sd webui forge|forge)\b/i, idPrefix: 'render-inpaint', capabilityId: 'render-studio', operation: 'inpaint', purpose: 'Apply masked inpainting in Render Studio (Forge).', outputFormats: ['png'] },
  { match: /\b(render studio|sd webui forge|forge)\b.*\b(img2img|edit|retouch|hires|upscale)\b|\b(img2img|edit|retouch|hires|upscale)\b.*\b(render studio|sd webui forge|forge)\b/i, idPrefix: 'render-edit', capabilityId: 'render-studio', operation: 'image-edit', purpose: 'Edit or Hires.fix an image in Render Studio.', outputFormats: ['png'], buildInputs: clause => ({ prompt: clause.slice(0, 600), enableHr: true }) },
  { match: /\b(render studio|sd webui forge|forge)\b.*\b(image|picture|illustration|artwork|render)\b|\b(image|picture|illustration|artwork|render)\b.*\b(render studio|sd webui forge|forge)\b/i, idPrefix: 'render-image', capabilityId: 'render-studio', operation: 'render-image', purpose: 'Generate a prompt-only image in Render Studio.', outputFormats: ['png'], buildInputs: clause => ({ prompt: clause.slice(0, 600) }) },
  { match: /\b(cancel|stop)\b.*\b(gif story|gif-story|gif maker)\b.*\b(export|job|render|worker)\b|\b(gif story|gif-story|gif maker)\b.*\b(cancel|stop)\b.*\b(export|job|render|worker)\b/i, idPrefix: 'gif-cancel-export', capabilityId: 'gif-story-control', operation: 'cancel-export', purpose: 'Cancel an active GIF Story export job.', outputFormats: ['job-status'] },
  { match: /\b(gif story|gif-story|gif maker)\b.*\b(rife|interpolat(?:e|ed|ion)|smooth(?:ing|er)?|2x|4x|60 ?fps)\b|\b(rife|interpolat(?:e|ed|ion))\b.*\b(gif story|gif-story|gif maker|video|clip|animation|gif)\b/i, idPrefix: 'gif-interpolate', capabilityId: 'gif-story', operation: 'interpolate', purpose: 'Run non-destructive 2x/4x optical-flow frame interpolation on a pinned video/animation asset.', outputFormats: ['mp4'], buildInputs: clause => ({ multiplier: /\b4x\b/i.test(clause) ? 4 : 2, format: /\bgif\b/i.test(clause) ? 'gif' : 'mp4' }) },
  { match: /\b(gif story|gif-story|gif maker)\b.*\b(animat(?:e|ed|ion)|mp4|apng|export)\b|\b(animat(?:e|ed|ion)|mp4|apng|export)\b.*\b(gif story|gif-story|gif maker)\b/i, idPrefix: 'gif-animate', capabilityId: 'gif-story', operation: 'animation', purpose: 'Animate storyboard frames in GIF Story.', outputFormats: ['mp4'] },
  { match: /\b(gif story|gif-story|gif maker)\b.*\bstoryboard\b|\bstoryboard\b.*\b(gif story|gif-story|gif maker)\b/i, idPrefix: 'gif-storyboard', capabilityId: 'gif-story', operation: 'storyboard', purpose: 'Build structured storyboard panel specs in GIF Story.', outputFormats: ['png'], buildInputs: clause => ({ script: clause.slice(0, 600), generateFrames: false }) },
  { match: /\b(gif story|gif-story|gif maker)\b.*\b(panel|still|frame|image|illustration)\b|\b(panel|still|frame|image|illustration)\b.*\b(gif story|gif-story|gif maker)\b/i, idPrefix: 'gif-panel', capabilityId: 'gif-story', operation: 'generate-panel', purpose: 'Generate a bounded still panel in GIF Story.', outputFormats: ['png'], buildInputs: clause => ({ prompt: clause.slice(0, 600) }) },
  { match: /\b(musicgen|music studio|music|soundtrack|instrumental|track)\b/i, idPrefix: 'music-gen', capabilityId: 'music-studio', operation: 'generate-local', purpose: 'Generate a short local MusicGen Small instrumental.', outputFormats: ['wav'], buildInputs: clause => ({ prompt: clause.slice(0, 600), durationSeconds: 15 }) },
  { match: /\b(blender)\b.*\b(scene|composition|diorama|multi[- ]?object|stage|ground plane|dramatic lighting|soft lighting|studio lighting)\b/i, idPrefix: 'blender-scene', capabilityId: 'blender', operation: 'create-scene-preset', purpose: 'Compose a bounded multi-object Blender scene preset.', outputFormats: ['glb', 'png'] },
  { match: /\b(blender)\b.*\b(bevel|subdivide|wireframe|material|styled|icosphere|plane|brushed steel|crimson carbon|amber gold|emerald glass|matte slate|cobalt satin)\b/i, idPrefix: 'blender-styled', capabilityId: 'blender', operation: 'create-styled-asset', purpose: 'Create a bounded styled Blender asset preset.', outputFormats: ['glb', 'png'] },
  { match: /\b(blender)\b.*\b(sphere|cube|cylinder|cone|torus|primitive|3d|model)\b/i, idPrefix: 'blender-prim', capabilityId: 'blender', operation: 'create-primitive-preset', purpose: 'Create a fixed Blender primitive preset.', outputFormats: ['glb', 'png'] },
  { match: /\b(inpaint|mask|remove object|replace background)\b/i, idPrefix: 'image-inpaint', capabilityId: 'image-studio', operation: 'inpaint', purpose: 'Apply masked inpainting in Image Studio.', outputFormats: ['png'] },
  { match: /\b(vectoriz(?:e|ing|ation)|convert\b.*\bto\s+svg|trace\b.*\bto\s+svg)\b/i, idPrefix: 'image-vectorize', capabilityId: 'image-studio', operation: 'vectorize', purpose: 'Vectorize a pinned raster image into safe static SVG paths.', outputFormats: ['svg'], buildInputs: clause => ({ colors: /\b(4|four)\s*color/i.test(clause) ? 4 : /\b16\s*color/i.test(clause) ? 16 : 8, mode: /\b(crisp|pixel|sharp)\b/i.test(clause) ? 'crisp' : 'smooth' }) },
  { match: /\b(image|illustration|picture|artwork|logo|poster|portrait|draw)\b/i, idPrefix: 'image-gen', capabilityId: 'image-studio', operation: 'generate', purpose: 'Generate an image in Image Studio (ComfyUI).', outputFormats: ['png'], buildInputs: clause => ({ prompt: clause.slice(0, 600) }) },
  { match: /\b(website|web page|webpage|landing page|site)\b/i, idPrefix: 'website', capabilityId: 'website-builder', operation: 'web-app', purpose: 'Build a project-scoped website proposal.', outputFormats: ['html', 'zip'], buildInputs: clause => ({ title: clause.slice(0, 80) || 'Starter Website', tagline: clause.slice(0, 200), theme: 'slate', layout: 'cards' }) },
  { match: /\b(game|platformer|brick[- ]?breaker|arena[- ]?dodger)\b/i, idPrefix: 'game', capabilityId: 'game-builder', operation: 'game', purpose: 'Create an offline 2D game starter.', outputFormats: ['html', 'zip'], buildInputs: clause => ({ template: /\bbrick/i.test(clause) ? 'brick-breaker' : /\barena|dodg/i.test(clause) ? 'arena-dodger' : 'platformer', title: clause.slice(0, 80) || 'Starter Game', palette: 'midnight', difficulty: 'normal' }) },
  { match: /\b(github|repository|pull request|pr\b|commit)\b/i, idPrefix: 'research', capabilityId: 'github-research', operation: 'repository-research', purpose: 'Perform read-only GitHub repository research.', outputFormats: ['research-report'] },
  { match: /\b(project files?|workspace|edit code)\b/i, idPrefix: 'workspace', capabilityId: 'project-workspace', operation: 'project-files', purpose: 'Manage approval-gated project workspace files.', outputFormats: ['project-files'] },
];

function splitDagClauses(prompt: string): string[] {
  const clean = prompt.trim();
  if (!clean) return [];
  const primary = clean
    .split(/\s*(?:\band\s+then\b|\bafter\s+that\b|\bthen\b|;|\r?\n)+\s*/i)
    .map(part => part.replace(/^[,.\s]+|[,.\s]+$/g, '').trim())
    .filter(Boolean);
  if (primary.length > 1) return primary.slice(0, MAX_JINKY_TASK_PLAN_NODES);
  // Secondary split on " and " only when both sides resolve to a concrete capability.
  const andParts = clean
    .split(/\s+\band\b\s+/i)
    .map(part => part.replace(/^[,.\s]+|[,.\s]+$/g, '').trim())
    .filter(Boolean);
  if (andParts.length > 1 && andParts.every(part => DAG_CLAUSE_RULES.some(rule => rule.match.test(part)))) {
    return andParts.slice(0, MAX_JINKY_TASK_PLAN_NODES);
  }
  return primary;
}

/**
 * Build a dependency-ordered All-in-One DAG proposal from a natural-language creative brief.
 * Strictly advisory: never starts any engine, skips no approvals, and reports exact registered
 * executor availability for every proposed stage.
 */
export function proposeJinkyAllInOneDag(
  prompt: string,
  registeredExecutors: ReadonlyArray<{ capabilityId: string; operation: string }> = [],
): JinkyDagProposalResult {
  const clean = typeof prompt === 'string' ? prompt.trim() : '';
  const clauses = splitDagClauses(clean);
  const executorKeys = new Set(registeredExecutors.map(item => `${item.capabilityId}:${item.operation}`));
  const nodes: JinkyTaskPlanNode[] = [];
  const unmatchedClauses: string[] = [];
  const usedIds = new Map<string, number>();

  for (const clause of clauses) {
    const matched = DAG_CLAUSE_RULES.find(rule => rule.match.test(clause));
    if (!matched) {
      unmatchedClauses.push(clause);
      continue;
    }
    const capability = getRegisteredCreativeCapability(matched.capabilityId);
    if (!capability) {
      unmatchedClauses.push(clause);
      continue;
    }
    const count = (usedIds.get(matched.idPrefix) ?? 0) + 1;
    usedIds.set(matched.idPrefix, count);
    const id = count === 1 ? matched.idPrefix : `${matched.idPrefix}-${count}`;
    const dependsOn = nodes.length > 0 ? [nodes[nodes.length - 1].id] : [];
    nodes.push({
      id,
      capabilityId: matched.capabilityId,
      operation: matched.operation,
      purpose: matched.purpose,
      dependsOn,
      inputAssets: [],
      outputFormats: [...matched.outputFormats],
      inputs: matched.buildInputs ? matched.buildInputs(clause) : {},
    });
  }

  if (nodes.length === 0) {
    return {
      ok: false,
      prompt: clean,
      clauses,
      unmatchedClauses,
      preview: null,
      errors: ['No registered PanelForge capabilities matched this brief yet. Try naming specific steps (e.g. Image Studio, Render Studio, GIF Story, Music Studio, Blender, AudioDeck, or StreamInject).'],
      nodeReadiness: [],
      allExecutorsRegistered: false,
      autoExecutes: false,
    };
  }

  const nodeReadiness: JinkyDagProposalNodeReadiness[] = nodes.map(node => {
    const cap = getRegisteredCreativeCapability(node.capabilityId)!;
    return {
      nodeId: node.id,
      capabilityId: node.capabilityId,
      operation: node.operation,
      dependsOn: [...node.dependsOn],
      executorRegistered: executorKeys.has(`${node.capabilityId}:${node.operation}`),
      permission: cap.permission,
      availability: cap.availability,
    };
  });

  const validated = validateJinkyTaskPlan({
    schemaVersion: 1,
    summary: `All-in-One DAG (${nodes.length} stage${nodes.length === 1 ? '' : 's'}): ${clean.slice(0, 120)}`,
    nodes,
  });

  return {
    ok: validated.ok,
    prompt: clean,
    clauses,
    unmatchedClauses,
    preview: validated.ok ? validated : null,
    errors: validated.ok ? [] : validated.errors,
    nodeReadiness,
    allExecutorsRegistered: nodeReadiness.every(item => item.executorRegistered),
    autoExecutes: false,
  };
}

