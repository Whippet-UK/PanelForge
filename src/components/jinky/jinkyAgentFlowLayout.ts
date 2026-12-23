export interface JinkyAgentFlowNode {
  id: string;
  capabilityId: string;
  operation: string;
  purpose: string;
  dependsOn?: string[];
}

export interface JinkyAgentFlowPosition {
  id: string;
  x: number;
  y: number;
  layer: number;
  row: number;
}

export interface JinkyAgentFlowLayout {
  width: number;
  height: number;
  nodes: JinkyAgentFlowPosition[];
  edges: Array<{ from: string; to: string }>;
}

/** Deterministic left-to-right DAG layout using the validated execution order. */
export function layoutJinkyAgentFlow(
  nodes: JinkyAgentFlowNode[],
  executionOrder: string[],
): JinkyAgentFlowLayout {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const orderedIds = [...executionOrder.filter(id => byId.has(id))];
  for (const node of nodes) if (!orderedIds.includes(node.id)) orderedIds.push(node.id);

  const layers = new Map<string, number>();
  const rowCounts = new Map<number, number>();
  const positions: JinkyAgentFlowPosition[] = [];

  for (const id of orderedIds) {
    const node = byId.get(id)!;
    const layer = Math.max(0, ...(node.dependsOn ?? []).filter(dep => byId.has(dep)).map(dep => (layers.get(dep) ?? 0) + 1));
    const row = rowCounts.get(layer) ?? 0;
    rowCounts.set(layer, row + 1);
    layers.set(id, layer);
    positions.push({ id, x: 48 + layer * 252, y: 40 + row * 132, layer, row });
  }

  const known = new Set(byId.keys());
  const edges = nodes.flatMap(node => (node.dependsOn ?? [])
    .filter(dep => known.has(dep))
    .map(dep => ({ from: dep, to: node.id })));
  const maxLayer = Math.max(0, ...positions.map(node => node.layer));
  const maxRows = Math.max(1, ...rowCounts.values());
  return {
    width: 48 + (maxLayer + 1) * 252 + 48,
    height: 40 + maxRows * 132 + 40,
    nodes: positions,
    edges,
  };
}
