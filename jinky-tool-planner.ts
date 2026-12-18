/** Strict parser for the JSON-fallback, read-only project tool planner. */
export const MAX_PLANNED_WORKSPACE_READS = 3;
export const MAX_PROJECT_CONTEXT_READS = 12;

export function parseWorkspaceReadPlan(raw: unknown, availablePaths: readonly string[]): string[] {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Planner returned no JSON plan.');
  const cleaned = raw.replace(/<think>[\s\S]*?<\\/think>/gi, '').trim();
  const unfenced = cleaned.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Planner response did not contain a JSON object.');
  let parsed: unknown;
  try { parsed = JSON.parse(unfenced.slice(start, end + 1)); }
  catch { throw new Error('Planner response contained invalid JSON.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Planner plan must be an object.');
  const record = parsed as Record<string, unknown>;
  if (Object.keys(record).length !== 1 || !Object.prototype.hasOwnProperty.call(record, 'reads') || !Array.isArray(record.reads)) {
    throw new Error('Planner plan must contain only a reads array.');
  }
  if (record.reads.length > MAX_PLANNED_WORKSPACE_READS) throw new Error('Planner requested too many file reads.');
  const allowed = new Set(availablePaths);
  const seen = new Set<string>();
  for (const item of record.reads) {
    if (typeof item !== 'string' || !item.trim() || item.length > 240) throw new Error('Planner included an invalid workspace path.');
    if (seen.has(item)) throw new Error('Planner included a duplicate workspace path.');
    if (!allowed.has(item)) throw new Error('Planner requested a file outside the workspace listing.');
    seen.add(item);
  }
  return record.reads as string[];
}

export function mandatoryProjectGuidancePaths(availablePaths: readonly string[], prompt: string): string[] {
  const available = new Set(availablePaths);
  const paths = [
    'AI_START_HERE.md',
    'AGENTS.md',
    'docs/WORK_SESSION_HANDOVER.md',
    'docs/project/BUILD_ROADMAP.md',
    'docs/project/PROJECT_CHANGELOG.md',
    'docs/project/PROJECT_ISSUES_AND_FIXES.md',
    'docs/project/PROJECT_FEATURE_CATALOG.md',
  ];
  if (/dependenc|package|model|download|install|upgrade/i.test(prompt)) paths.push('docs/project/DEPENDENCIES_AND_DOWNLOADS.md');
  if (/transfer|copy from|move from|gina.?ai/i.test(prompt)) paths.push('docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md');
  if (/audiodeck|audio deck|voice|speech/i.test(prompt)) paths.push('docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md');
  else paths.push('docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md');
  if (/asset|media|studio|handoff|cross.?studio/i.test(prompt)) paths.push('docs/CONNECTED_CREATIVE_ECOSYSTEM.md');
  if (/ui|interface|button|component|frontend|layout/i.test(prompt)) paths.push('docs/UI_EXPLANATION_STANDARDS.md');
  return paths.filter((item, index) => available.has(item) && paths.indexOf(item) === index).slice(0, MAX_PROJECT_CONTEXT_READS);
}
