import { AlertTriangle, CheckCircle2, Compass, Route } from 'lucide-react';
import {
  AUTOMATA_STATES,
  CAYLEY_CYCLE_ORDER,
  TRANSITION_TABLE,
  findShortestPathToSolved,
  type AutomataStateId,
  type MoveSymbol,
} from '../cube/automata';

interface AutomataPanelProps {
  currentState: AutomataStateId;
  inSubgroup: boolean;
  isSolving: boolean;
  activeMove: MoveSymbol | null;
}

interface NodePosition {
  id: AutomataStateId;
  x: number;
  y: number;
}

const SVG_SIZE = 276;
const CENTER = SVG_SIZE / 2;
const RING_RADIUS = 100;

const NODE_POSITIONS: Record<AutomataStateId, NodePosition> = (() => {
  const map = {} as Record<AutomataStateId, NodePosition>;
  CAYLEY_CYCLE_ORDER.forEach((id, idx) => {
    const angle = (idx / CAYLEY_CYCLE_ORDER.length) * Math.PI * 2 - Math.PI / 2;
    map[id] = {
      id,
      x: CENTER + Math.cos(angle) * RING_RADIUS,
      y: CENTER + Math.sin(angle) * RING_RADIUS,
    };
  });
  return map;
})();

const CYCLE_EDGES: Array<{
  from: AutomataStateId;
  to: AutomataStateId;
  move: MoveSymbol;
}> = CAYLEY_CYCLE_ORDER.map((from, idx) => {
  const to = CAYLEY_CYCLE_ORDER[(idx + 1) % CAYLEY_CYCLE_ORDER.length];
  const move: MoveSymbol = TRANSITION_TABLE[from].U === to ? 'U' : 'R';
  return { from, to, move };
});

function edgeKey(a: AutomataStateId, b: AutomataStateId): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

export function AutomataPanel({
  currentState,
  inSubgroup,
  isSolving,
  activeMove,
}: AutomataPanelProps) {
  const isSolved = inSubgroup && currentState === 'q0';
  const outgoing = TRANSITION_TABLE[currentState];

  const bfsPath = inSubgroup ? findShortestPathToSolved(currentState) : [];
  const bfsEdgeSet = new Set<string>(
    bfsPath.map((s) => edgeKey(s.from, s.to)),
  );

  const activeTransitionTarget =
    inSubgroup && activeMove ? TRANSITION_TABLE[currentState][activeMove] : null;
  const activeEdge = activeTransitionTarget
    ? edgeKey(currentState, activeTransitionTarget)
    : null;

  return (
    <section
      aria-label="12-State DFA Cayley Graph"
      className="flex flex-col bg-[#121824] border border-white/[0.08] rounded-xl overflow-y-auto subtle-scroll lg:h-full"
    >
      {/* Header & Live DFA State */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xs sm:text-sm font-semibold text-slate-200 truncate">
            12-State DFA ⟨U2, R2⟩
          </h2>

          {!inSubgroup ? (
            <span className="font-mono-tabular text-[11px] text-amber-400 whitespace-nowrap">
              Paused
            </span>
          ) : isSolving ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 whitespace-nowrap">
              <Route className="w-3 h-3 shrink-0" />
              Solving
            </span>
          ) : isSolved ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 whitespace-nowrap">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              Solved
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 font-mono-tabular whitespace-nowrap">
              <Compass className="w-3 h-3 shrink-0" />
              {bfsPath.length} to q0
            </span>
          )}
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <span
            className={`font-mono-tabular text-2xl font-bold leading-none ${
              !inSubgroup
                ? 'text-slate-500'
                : isSolved
                  ? 'text-emerald-400'
                  : 'text-slate-50'
            }`}
          >
            {inSubgroup ? currentState : '—'}
          </span>

          <p className="text-[11px] text-slate-400 font-mono-tabular whitespace-nowrap">
            {inSubgroup ? (
              <>
                <span className="text-sky-400">U2→{outgoing.U}</span>
                <span className="mx-1 text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-amber-400">R2→{outgoing.R}</span>
              </>
            ) : (
              <span>Re-syncs at q0</span>
            )}
          </p>
        </div>
      </div>

      {/* Outside-Subgroup Banner */}
      {!inSubgroup && (
        <div className="mx-3 mt-2.5 px-2.5 py-2 rounded-lg bg-amber-500/12 border border-amber-400/35 flex items-start gap-2 text-[11px] leading-snug text-amber-200 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Outside 12-State DFA Subgroup (4.3×10¹⁹ states) — Handled by PDA
            Stack!
          </span>
        </div>
      )}

      {/* 12-Node Cayley Ring Graph (q0..q11) */}
      <div
        className={`px-3 py-2 border-b border-white/[0.08] flex flex-col items-center shrink-0 transition-opacity ${
          inSubgroup ? 'opacity-100' : 'opacity-40'
        }`}
      >
        <svg
          viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
          className="w-full max-w-[186px] h-auto select-none"
          role="img"
          aria-label={`D6 Cayley state transition diagram ${
            inSubgroup
              ? `currently at state ${currentState}`
              : 'paused outside subgroup'
          }`}
        >
          {/* Edges */}
          {CYCLE_EDGES.map(({ from, to, move }) => {
            const p1 = NODE_POSITIONS[from];
            const p2 = NODE_POSITIONS[to];
            const key = edgeKey(from, to);
            const isActiveEdge = activeEdge === key;
            const isOnBfsPath = bfsEdgeSet.has(key);

            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            const dx = mx - CENTER;
            const dy = my - CENTER;
            const len = Math.hypot(dx, dy) || 1;
            const labelX = mx + (dx / len) * 14;
            const labelY = my + (dy / len) * 14;

            const baseStroke = move === 'U' ? '#38BDF8' : '#F59E0B';
            const strokeOpacity = isActiveEdge
              ? 1
              : isOnBfsPath
                ? 0.85
                : 0.24;
            const strokeWidth = isActiveEdge ? 3.2 : isOnBfsPath ? 2.2 : 1.3;

            return (
              <g key={key}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={baseStroke}
                  strokeOpacity={strokeOpacity}
                  strokeWidth={strokeWidth}
                  strokeDasharray={
                    isOnBfsPath && !isActiveEdge && !isSolving
                      ? '4 3'
                      : undefined
                  }
                />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="font-mono-tabular"
                  fontSize="9"
                  fontWeight={isActiveEdge || isOnBfsPath ? 700 : 500}
                  fill={baseStroke}
                  fillOpacity={isActiveEdge || isOnBfsPath ? 0.95 : 0.45}
                >
                  {move}
                </text>
              </g>
            );
          })}

          {/* Center summary text */}
          <text
            x={CENTER}
            y={CENTER - 8}
            textAnchor="middle"
            dominantBaseline="central"
            className="font-mono-tabular"
            fontSize="10.5"
            fill="#94A3B8"
          >
            {!inSubgroup ? 'Subgroup' : isSolved ? 'Goal State' : 'BFS Shortest'}
          </text>
          <text
            x={CENTER}
            y={CENTER + 10}
            textAnchor="middle"
            dominantBaseline="central"
            className="font-mono-tabular"
            fontSize="14"
            fontWeight="700"
            fill={!inSubgroup ? '#FBBF24' : isSolved ? '#34D399' : '#F8FAFC'}
          >
            {!inSubgroup
              ? 'Paused'
              : isSolved
                ? 'q0 = 0'
                : `${bfsPath.length} moves`}
          </text>

          {/* Nodes */}
          {CAYLEY_CYCLE_ORDER.map((id) => {
            const pos = NODE_POSITIONS[id];
            const isCurrent = inSubgroup && id === currentState;
            const isGoal = id === 'q0';
            const isNextTarget = inSubgroup && id === activeTransitionTarget;

            let fill = '#1A2232';
            let stroke = '#334155';
            let textFill = '#CBD5E1';

            if (isCurrent) {
              fill = isGoal ? '#059669' : '#0284C7';
              stroke = isGoal ? '#6EE7B7' : '#7DD3FC';
              textFill = '#FFFFFF';
            } else if (isNextTarget) {
              fill = '#1E293B';
              stroke = '#38BDF8';
              textFill = '#F8FAFC';
            } else if (isGoal) {
              fill = '#132520';
              stroke = '#10B981';
              textFill = '#6EE7B7';
            }

            return (
              <g key={id}>
                {isGoal && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={19.5}
                    fill="none"
                    stroke="#10B981"
                    strokeOpacity={isCurrent ? 0.85 : 0.45}
                    strokeWidth={1.2}
                  />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={15}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isCurrent ? 2.2 : 1.4}
                />
                <text
                  x={pos.x}
                  y={pos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="font-mono-tabular"
                  fontSize="10"
                  fontWeight={isCurrent || isGoal ? 700 : 500}
                  fill={textFill}
                >
                  {id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Complete Compact Transition Table (q0 - q11) */}
      <div
        className={`px-3 py-2.5 shrink-0 transition-opacity ${
          inSubgroup ? 'opacity-100' : 'opacity-55'
        }`}
      >
        <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
          <span className="font-medium text-slate-300">Transition Table</span>
          <span className="font-mono-tabular">δ(q, U/R)</span>
        </div>

        <div className="grid grid-cols-2 gap-1 text-[10.5px] font-mono-tabular">
          {AUTOMATA_STATES.map((id) => {
            const rule = TRANSITION_TABLE[id];
            const isCurrent = inSubgroup && id === currentState;
            return (
              <div
                key={id}
                className={`flex items-center justify-between gap-1 px-2 py-1 rounded border transition-colors ${
                  isCurrent
                    ? id === 'q0'
                      ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40'
                      : 'bg-sky-500/15 text-sky-100 border-sky-500/40'
                    : 'bg-[#0E131D] text-slate-300 border-white/[0.05]'
                }`}
              >
                <span
                  className={`font-semibold shrink-0 ${
                    isCurrent
                      ? id === 'q0'
                        ? 'text-emerald-300'
                        : 'text-sky-300'
                      : id === 'q0'
                        ? 'text-emerald-400'
                        : 'text-slate-100'
                  }`}
                >
                  {id}
                </span>
                <span className="whitespace-nowrap">
                  <span className="text-sky-400">U→{rule.U}</span>
                  <span className="mx-0.5 text-slate-600">·</span>
                  <span className="text-amber-400">R→{rule.R}</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
