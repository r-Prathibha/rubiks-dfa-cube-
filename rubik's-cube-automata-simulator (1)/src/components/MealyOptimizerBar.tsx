import { Cpu } from 'lucide-react';
import type { MealyAngleState, MealySnapshot } from '../cube/automata';

interface MealyOptimizerBarProps {
  enabled: boolean;
  onToggle: () => void;
  disabled?: boolean;
  snapshot: MealySnapshot;
  totalSavedMoves: number;
}

const ANGLE_STATES: MealyAngleState[] = ['0°', '90°', '180°', '270°'];

export function MealyOptimizerBar({
  enabled,
  onToggle,
  disabled = false,
  snapshot,
  totalSavedMoves,
}: MealyOptimizerBarProps) {
  return (
    <section
      aria-label="Mealy Machine Optimizer"
      className="bg-[#121824] border border-white/[0.08] rounded-xl px-4 py-2.5 shrink-0"
    >
      {/* Top Row: Title + Live ON/OFF Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="w-4 h-4 text-sky-400 shrink-0" />
          <h2 className="font-display text-xs sm:text-sm font-semibold text-slate-100 whitespace-nowrap">
            Mealy Machine Optimizer
          </h2>
          <span className="hidden sm:inline text-[11px] text-slate-500 font-mono-tabular whitespace-nowrap">
            · Saved {totalSavedMoves}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={onToggle}
          disabled={disabled}
          className={`inline-flex items-center gap-2 px-2.5 py-1 min-h-[32px] rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
            enabled
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/20'
              : 'bg-[#1A2232] border-white/[0.12] text-slate-300 hover:text-white'
          }`}
        >
          <span className="font-mono-tabular">
            Mealy Optimizer: {enabled ? 'ON' : 'OFF'}
          </span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
              enabled ? 'bg-emerald-500' : 'bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                enabled ? 'translate-x-3.5' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
      </div>

      {/* Bottom Row: Live Mealy State (0°, 90°, 180°, 270°) + Output Symbol */}
      <div className="mt-2 pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-0.5">State:</span>
          <div className="inline-flex items-center gap-1 font-mono-tabular">
            {ANGLE_STATES.map((angle) => {
              const isActive = snapshot.angleState === angle;
              return (
                <span
                  key={angle}
                  className={`px-1.5 py-0.5 rounded text-[11px] border ${
                    isActive
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 font-semibold'
                      : 'bg-[#0B0F17] border-white/[0.06] text-slate-500'
                  }`}
                >
                  {angle}
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono-tabular min-w-0">
          <span className="text-[11px] text-slate-400 shrink-0">
            Out:{' '}
            <strong
              className={
                snapshot.eventType === 'cancel'
                  ? 'text-emerald-300'
                  : snapshot.eventType === 'merge'
                    ? 'text-amber-300'
                    : 'text-slate-100'
              }
            >
              {snapshot.outputSymbol}
            </strong>
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] text-slate-400 truncate max-w-[200px]">
            {snapshot.summary}
          </span>
        </div>
      </div>
    </section>
  );
}
