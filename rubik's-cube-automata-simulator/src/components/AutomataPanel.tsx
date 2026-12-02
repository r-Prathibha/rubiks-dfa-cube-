import { CheckCircle2, Compass, Route, Shuffle } from 'lucide-react';
import {
  AUTOMATA_STATES,
  CAYLEY_CYCLE_ORDER,
  TRANSITION_TABLE,
  findShortestPathToSolved,
  getMoveNotation,
  type AutomataStateId,
  type MoveSymbol,
  type SolveStep,
} from '../cube/automata';

export type SimulationMode = 'idle' | 'turning' | 'scrambling' | 'solving';

interface AutomataPanelProps {
  currentState: AutomataStateId;
  mode: SimulationMode;
  activeMove: MoveSymbol | null;
  solveSteps: SolveStep[];
  activeSolveIndex: number;
  moveCount: number;
}

interface NodePosition {
  id: AutomataStateId;
  x: number;
  y: number;
}

const SVG_SIZE = 320;
const CENTER = SVG_SIZE / 2;
const RING_RADIUS = 114;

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
  mode,
  activeMove,
  solveSteps,
  activeSolveIndex,
  moveCount,
}: AutomataPanelProps) {
  const isSolved = currentState === 'q0';
  const outgoing = TRANSITION_TABLE[currentState];

  // Live BFS shortest path from current state (or active solve plan)
  const displayedPath =
    mode === 'solving' && solveSteps.length > 0
      ? solveSteps
      : findShortestPathToSolved(currentState);

  const bfsEdgeSet = new Set<string>(
    displayedPath.map((s) => edgeKey(s.from, s.to)),
  );

  const activeTransitionTarget = activeMove
    ? TRANSITION_TABLE[currentState][activeMove]
    : null;
  const activeEdge = activeTransitionTarget
    ? edgeKey(currentState, activeTransitionTarget)
    : null;

  return (
    <aside
      aria-label="Automata State Monitor"
      className="flex flex-col bg-[#121824] border border-white/[0.08] rounded-xl overflow-hidden h-full"
    >
      {/* Header & Live Current State */}
      <div className="px-5 pt-5 pb-4 border-b border-white/[0.08]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-300">
              Automata State
            </h2>
            <div className="mt-1.5 flex items-baseline gap-3">
              <span
                className={`font-mono-tabular text-4xl font-bold tracking-tight ${
                  isSolved ? 'text-emerald-400' : 'text-slate-50'
                }`}
              >
                {currentState}
              </span>
              <span className="text-xs text-slate-400 font-mono-tabular">
                Moves: {moveCount}
              </span>
            </div>
          </div>

          <div className="text-right">
            {mode === 'solving' ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400">
                <Route className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">
                  Solving · Step {Math.min(activeSolveIndex + 1, solveSteps.length)}/
                  {solveSteps.length}
                </span>
              </div>
            ) : mode === 'scrambling' ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                <Shuffle className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Scrambling</span>
              </div>
            ) : isSolved ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">Solved</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap font-mono-tabular">
                  {displayedPath.length}{' '}
                  {displayedPath.length === 1 ? 'step' : 'steps'} to q0
                </span>
              </div>
            )}

            <p className="mt-1.5 text-xs text-slate-400 font-mono-tabular whitespace-nowrap">
              <span className="text-sky-400">U2→{outgoing.U}</span>
              <span className="mx-1.5 text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-amber-400">R2→{outgoing.R}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Live 12-State Cayley Ring Graph (q0..q11) */}
      <div className="px-5 py-4 border-b border-white/[0.08] flex flex-col items-center">
        <div className="w-full flex items-center justify-between text-xs text-slate-400 mb-1">
          <span>Transition Graph (q0–q11)</span>
          <div className="flex items-center gap-3 font-mono-tabular">
            <span className="flex items-center gap-1.5 text-sky-400">
              <span className="inline-block w-3 h-[2px] bg-sky-400" />
              U2
            </span>
            <span className="flex items-center gap-1.5 text-amber-400">
              <span className="inline-block w-3 h-[2px] bg-amber-400" />
              R2
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
          className="w-full max-w-[270px] h-auto select-none"
          role="img"
          aria-label={`D6 Cayley state transition diagram currently at state ${currentState}`}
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
                : 0.22;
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
                    isOnBfsPath && !isActiveEdge && mode !== 'solving'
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
            fontSize="11"
            fill="#94A3B8"
          >
            {isSolved ? 'Goal State' : 'BFS Distance'}
          </text>
          <text
            x={CENTER}
            y={CENTER + 10}
            textAnchor="middle"
            dominantBaseline="central"
            className="font-mono-tabular"
            fontSize="15"
            fontWeight="700"
            fill={isSolved ? '#34D399' : '#F8FAFC'}
          >
            {isSolved ? 'q0 = 0' : `${displayedPath.length} moves`}
          </text>

          {/* Nodes */}
          {CAYLEY_CYCLE_ORDER.map((id) => {
            const pos = NODE_POSITIONS[id];
            const isCurrent = id === currentState;
            const isGoal = id === 'q0';
            const isNextTarget = id === activeTransitionTarget;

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
                    r={20}
                    fill="none"
                    stroke="#10B981"
                    strokeOpacity={isCurrent ? 0.85 : 0.45}
                    strokeWidth={1.2}
                  />
                )}
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={15.5}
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
                  fontSize="10.5"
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

      {/* BFS Shortest Path Preview / Live Auto-Solve Trace */}
      <div className="px-5 py-3.5 border-b border-white/[0.08]">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-medium text-slate-300">
            {mode === 'solving' ? 'Auto-Solve BFS Path' : 'BFS Shortest Path to q0'}
          </span>
          <span className="font-mono-tabular text-slate-400">
            {displayedPath.length === 0
              ? '0 steps'
              : `${displayedPath.length} ${displayedPath.length === 1 ? 'step' : 'steps'}`}
          </span>
        </div>

        {displayedPath.length === 0 ? (
          <p className="text-xs text-slate-400">
            Cube is at <span className="font-mono-tabular text-emerald-400">q0</span>{' '}
            (Solved). Apply U2, R2, or Scramble to explore states.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-y-1.5 gap-x-1 text-xs font-mono-tabular">
            <span className="text-slate-300 font-semibold">
              {displayedPath[0].from}
            </span>
            {displayedPath.map((step, idx) => {
              const isActiveStep = mode === 'solving' && idx === activeSolveIndex;
              const isCompletedStep =
                mode === 'solving' && idx < activeSolveIndex;

              return (
                <span
                  key={`${step.from}-${step.move}-${idx}`}
                  className={`inline-flex items-center gap-1 ${
                    isCompletedStep
                      ? 'text-slate-500'
                      : isActiveStep
                        ? 'text-white font-semibold'
                        : 'text-slate-300'
                  }`}
                >
                  <span className="text-slate-500">→</span>
                  <span
                    className={
                      isActiveStep
                        ? 'px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/40'
                        : step.move === 'U'
                          ? 'text-sky-400'
                          : 'text-amber-400'
                    }
                  >
                    {getMoveNotation(step.move)}
                  </span>
                  <span
                    className={
                      step.to === 'q0'
                        ? 'text-emerald-400 font-semibold'
                        : isActiveStep
                          ? 'text-white'
                          : 'text-slate-400'
                    }
                  >
                    {step.to}
                  </span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact Transition Table (q0 - q11) */}
      <div className="px-5 py-3.5 flex-1 min-h-0 flex flex-col">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span className="font-medium text-slate-300">Transition Table</span>
          <span className="font-mono-tabular">δ(q, U/R)</span>
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto subtle-scroll pr-0.5 text-xs font-mono-tabular">
          {AUTOMATA_STATES.map((id) => {
            const rule = TRANSITION_TABLE[id];
            const isCurrent = id === currentState;
            return (
              <div
                key={id}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-md transition-colors ${
                  isCurrent
                    ? id === 'q0'
                      ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/40'
                      : 'bg-sky-500/15 text-sky-100 border border-sky-500/40'
                    : 'text-slate-400 border border-transparent hover:bg-white/[0.03]'
                }`}
              >
                <span
                  className={`font-semibold ${
                    isCurrent
                      ? id === 'q0'
                        ? 'text-emerald-300'
                        : 'text-sky-300'
                      : id === 'q0'
                        ? 'text-emerald-400/80'
                        : 'text-slate-200'
                  }`}
                >
                  {id}
                </span>
                <span className="text-[11px] whitespace-nowrap">
                  <span className="text-sky-400/90">U→{rule.U}</span>
                  <span className="mx-1 text-slate-600">·</span>
                  <span className="text-amber-400/90">R→{rule.R}</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
