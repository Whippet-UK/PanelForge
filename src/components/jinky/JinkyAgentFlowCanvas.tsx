import React, { useMemo, useRef, useState } from 'react';
import { layoutJinkyAgentFlow, type JinkyAgentFlowNode } from './jinkyAgentFlowLayout';

export interface JinkyAgentFlowProgress {
  stage: 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled';
  nodeId?: string;
  message: string;
  completedNodeIds: string[];
  totalNodes: number;
}

interface Props {
  nodes: JinkyAgentFlowNode[];
  executionOrder: string[];
  progress: JinkyAgentFlowProgress[];
}

type NodeState = 'pending' | 'running' | 'completed' | 'failed';

export function JinkyAgentFlowCanvas({ nodes, executionOrder, progress }: Props) {
  const layout = useMemo(() => layoutJinkyAgentFlow(nodes, executionOrder), [nodes, executionOrder]);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const stateFor = (id: string): NodeState => {
    if (progress.some(event => event.completedNodeIds.includes(id))) return 'completed';
    const latest = [...progress].reverse().find(event => event.nodeId === id);
    if (latest?.stage === 'failed' || latest?.stage === 'cancelled') return 'failed';
    if (latest?.stage === 'running') return 'running';
    return 'pending';
  };
  const colors: Record<NodeState, { fill: string; stroke: string; label: string }> = {
    pending: { fill: '#172033', stroke: '#64748b', label: 'Pending' },
    running: { fill: '#102b45', stroke: '#38bdf8', label: 'Running' },
    completed: { fill: '#123226', stroke: '#34d399', label: 'Completed' },
    failed: { fill: '#3a1d27', stroke: '#fb7185', label: 'Failed' },
  };
  const latestMessage = progress[progress.length - 1]?.message || 'Awaiting approval and execution.';
  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.target !== event.currentTarget) return;
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: offset.x, originY: offset.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    setOffset({ x: active.originX + event.clientX - active.startX, y: active.originY + event.clientY - active.startY });
  };
  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };
  const zoom = (direction: number) => setScale(current => Math.max(0.5, Math.min(2, Number((current + direction).toFixed(2)))));

  return <section className="mt-3 rounded border border-slate-700 bg-slate-950/60 p-2">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <div><h4 className="text-xs font-semibold text-slate-100">Agent Flow graph</h4><p className="text-[10px] text-slate-500">{nodes.length} task node{nodes.length === 1 ? '' : 's'} · dependency order · {Math.round(scale * 100)}%</p></div>
      <div className="flex gap-1">
        <button type="button" onClick={() => zoom(0.1)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300" aria-label="Zoom in">+</button>
        <button type="button" onClick={() => zoom(-0.1)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300" aria-label="Zoom out">−</button>
        <button type="button" onClick={() => { setScale(1); setOffset({ x: 0, y: 0 }); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300">Reset</button>
      </div>
    </div>
    <div className="overflow-hidden rounded border border-slate-800 bg-slate-950">
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} width="100%" height="260" role="img" aria-label="Dependency graph of the approved Jinky task plan" style={{ touchAction: 'none', cursor: 'grab' }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <defs><marker id="jinky-flow-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#64748b" /></marker></defs>
        <g transform={`translate(${offset.x} ${offset.y}) scale(${scale})`}>
          {layout.edges.map((edge, index) => {
            const from = layout.nodes.find(node => node.id === edge.from);
            const to = layout.nodes.find(node => node.id === edge.to);
            if (!from || !to) return null;
            const x1 = from.x + 184, y1 = from.y + 42, x2 = to.x, y2 = to.y + 42;
            const middle = (x1 + x2) / 2;
            return <path key={index} d={`M ${x1} ${y1} C ${middle} ${y1}, ${middle} ${y2}, ${x2} ${y2}`} fill="none" stroke="#64748b" strokeWidth="2" markerEnd="url(#jinky-flow-arrow)" />;
          })}
          {layout.nodes.map(position => {
            const node = nodes.find(item => item.id === position.id)!;
            const state = stateFor(node.id);
            const color = colors[state];
            return <g key={node.id} transform={`translate(${position.x} ${position.y})`}>
              <rect width="184" height="84" rx="9" fill={color.fill} stroke={color.stroke} strokeWidth="2" />
              <text x="12" y="19" fill="#f8fafc" fontSize="11" fontWeight="600">{node.id.slice(0, 24)}</text>
              <text x="12" y="37" fill="#cbd5e1" fontSize="9">{(node.capabilityId + ' · ' + node.operation).slice(0, 32)}</text>
              <text x="12" y="54" fill="#94a3b8" fontSize="8">{node.purpose.slice(0, 34)}</text>
              <text x="12" y="73" fill={color.stroke} fontSize="9" fontWeight="600">{color.label}</text>
            </g>;
          })}
        </g>
      </svg>
    </div>
    <p className="mt-2 text-[10px] text-slate-400" aria-live="polite">{latestMessage}</p>
    <p className="mt-1 text-[9px] text-slate-600">Drag the graph background to pan. Node state reflects actual server progress events.</p>
  </section>;
}

export default JinkyAgentFlowCanvas;
