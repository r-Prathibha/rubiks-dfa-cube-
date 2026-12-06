import { useEffect, useRef } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import {
  FACE_METADATA,
  describeCubeMove,
  getMoveFace,
  type CubeRotationMove,
  type PdaStateId,
} from '../cube/automata';

interface PdaPanelProps {
  pdaState: PdaStateId;
  stack: CubeRotationMove[];
  activePopMove: CubeRotationMove | null;
  moveCount: number;
}

const FACE_COLOR_MAP: Record<string, string> = Object.fromEntries(
  FACE_METADATA.map((f) => [f.face, f.colorHex]),
);

export function PdaPanel({
  pdaState,
  stack,
  activePopMove,
  moveCount,
}: PdaPanelProps) {
  const stackScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (stackScrollRef.current) {
      stackScrollRef.current.scrollTop = 0;
    }
  }, [stack.length]);

  const isAccepted = pdaState === 'q2';
  const isPopping = pdaState === 'q1';

  const topToBottom = [...stack]
    .map((move, index) => ({ move, index }))
    .reverse();

  return (
    <section
      aria-label="Pushdown Automaton Live Stack"
      className="flex flex-col bg-[#121824] border border-white/[0.08] rounded-xl overflow-hidden min-h-[240px] max-h-[300px] lg:max-h-none lg:h-full"
    >
      {/* Header & PDA State */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <h2 className="font-display text-xs sm:text-sm font-semibold text-slate-200 truncate">
              PDA Live Stack
            </h2>
          </div>

          <span className="font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap">
            Depth {stack.length} · Moves {moveCount}
          </span>
        </div>

        {/* Active PDA State Row */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span
              className={`font-mono-tabular text-2xl font-bold leading-none ${
                isAccepted
                  ? 'text-emerald-400'
                  : isPopping
                    ? 'text-sky-400'
                    : 'text-slate-50'
              }`}
            >
              {pdaState}
            </span>
            {isAccepted ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 whitespace-nowrap">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                ACCEPTED - SOLVED
              </span>
            ) : isPopping ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 whitespace-nowrap">
                <ArrowUpFromLine className="w-3 h-3 shrink-0" />
                Solve / POP ({activePopMove ?? '…'})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 whitespace-nowrap">
                <ArrowDownToLine className="w-3 h-3 shrink-0" />
                Scramble / PUSH
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Visual LIFO Stack Container with Z0 at Base */}
      <div className="flex-1 min-h-0 flex flex-col bg-[#0B0F17]">
        <div
          ref={stackScrollRef}
          className="flex-1 min-h-0 overflow-y-auto subtle-scroll p-2 flex flex-col"
        >
          {topToBottom.length === 0 ? (
            <div className="my-auto py-4 px-2 text-center text-xs text-slate-500">
              Stack empty at <span className="font-mono-tabular text-slate-300">Z0</span>.
              Twist any face to push its inverse.
            </div>
          ) : (
            <div className="mt-auto flex flex-col gap-1">
              {topToBottom.map(({ move, index }, visualIdx) => {
                const isTop = visualIdx === 0;
                const face = getMoveFace(move);
                const faceColor = FACE_COLOR_MAP[face] ?? '#94A3B8';

                return (
                  <div
                    key={`${index}-${move}`}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
                      isTop && isPopping
                        ? 'bg-sky-500/20 border-sky-400/50 text-white'
                        : isTop
                          ? 'bg-[#1A2232] border-sky-400/35 text-slate-100'
                          : 'bg-[#121824] border-white/[0.06] text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-tabular text-[10px] text-slate-500 w-5 shrink-0">
                        #{index + 1}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] border border-white/20 shrink-0"
                        style={{ backgroundColor: faceColor }}
                        aria-hidden="true"
                      />
                      <span className="font-mono-tabular font-bold text-xs text-slate-50 w-6 shrink-0">
                        {move}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {describeCubeMove(move)}
                      </span>
                    </div>

                    {isTop && (
                      <span
                        className={`font-mono-tabular text-[10px] font-semibold shrink-0 ${
                          isPopping ? 'text-sky-300' : 'text-amber-300'
                        }`}
                      >
                        {isPopping ? 'POP' : 'TOP'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Z0 Base Marker */}
        <div
          className={`px-3 py-2 border-t flex items-center justify-between text-xs font-mono-tabular shrink-0 ${
            isAccepted
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : 'bg-[#121824] border-white/[0.08] text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs">Z0</span>
            <span className="text-[11px] opacity-80">Stack Base</span>
          </div>
          <span className="text-[10px]">
            {stack.length === 0 ? 'EMPTY' : 'BASE'}
          </span>
        </div>
      </div>
    </section>
  );
}
