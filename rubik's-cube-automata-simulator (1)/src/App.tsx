import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Shuffle, Sparkles } from 'lucide-react';
import {
  FACE_METADATA,
  applyTransition,
  compressStackWithMealy,
  generateUnifiedScramble,
  getQuarterTurns,
  isSubgroupDfaMove,
  pushInverseToPdaStack,
  quarterTurnsToAngle,
  type AutomataStateId,
  type CubeRotationMove,
  type MealySnapshot,
  type MoveSymbol,
  type PdaStateId,
} from './cube/automata';
import type { QueuedMove, RubikScene } from './cube/RubikScene';
import { CubeViewport } from './components/CubeViewport';
import { MealyOptimizerBar } from './components/MealyOptimizerBar';
import { PdaPanel } from './components/PdaPanel';
import { AutomataPanel } from './components/AutomataPanel';

type SimMode = 'idle' | 'turning' | 'scrambling' | 'solving';

const INITIAL_MEALY_SNAPSHOT: MealySnapshot = {
  angleState: '0°',
  outputSymbol: '—',
  eventType: 'idle',
  summary: 'Ready (Z₄ mod 360°)',
  savedCount: 0,
};

export default function App() {
  const sceneRef = useRef<RubikScene | null>(null);

  const [simMode, setSimMode] = useState<SimMode>('idle');
  const simModeRef = useRef<SimMode>('idle');

  // 12-State <U2, R2> DFA State
  const [dfaState, setDfaState] = useState<AutomataStateId>('q0');
  const dfaStateRef = useRef<AutomataStateId>('q0');
  const [dfaInSubgroup, setDfaInSubgroup] = useState<boolean>(true);
  const dfaInSubgroupRef = useRef<boolean>(true);
  const [activeDfaMove, setActiveDfaMove] = useState<MoveSymbol | null>(null);

  // Full-Cube PDA Live Stack State
  const [pdaState, setPdaState] = useState<PdaStateId>('q0');
  const [pdaStack, setPdaStack] = useState<CubeRotationMove[]>([]);
  const pdaStackRef = useRef<CubeRotationMove[]>([]);
  const [activePopMove, setActivePopMove] = useState<CubeRotationMove | null>(
    null,
  );
  const [moveCount, setMoveCount] = useState<number>(0);
  const hadActivityRef = useRef<boolean>(false);

  // Mealy Machine Optimizer State
  const [mealyEnabled, setMealyEnabled] = useState<boolean>(true);
  const mealyEnabledRef = useRef<boolean>(true);
  const [mealySnapshot, setMealySnapshot] = useState<MealySnapshot>(
    INITIAL_MEALY_SNAPSHOT,
  );
  const [totalSavedMoves, setTotalSavedMoves] = useState<number>(0);

  const updateSimMode = useCallback((next: SimMode) => {
    simModeRef.current = next;
    setSimMode(next);
  }, []);

  const syncDfaToSolved = useCallback(() => {
    dfaInSubgroupRef.current = true;
    setDfaInSubgroup(true);
    dfaStateRef.current = 'q0';
    setDfaState('q0');
  }, []);

  // Unified Twist Handler (supports U2, R2, and all 12 90° face turns)
  const handleTwist = useCallback(
    (move: CubeRotationMove) => {
      if (
        simModeRef.current === 'scrambling' ||
        simModeRef.current === 'solving'
      ) {
        return;
      }
      if (!sceneRef.current) return;

      hadActivityRef.current = true;
      setPdaState('q0');
      updateSimMode('turning');

      const durationMs = move === 'U2' || move === 'R2' ? 350 : 240;
      sceneRef.current.enqueueMove({
        move,
        durationMs,
        tag: 'manual',
      });
    },
    [updateSimMode],
  );

  // Multi-face Scramble
  const handleScramble = useCallback(() => {
    if (simModeRef.current !== 'idle' || !sceneRef.current) return;

    const sequence = generateUnifiedScramble(pdaStackRef.current, 8, 10);
    if (sequence.length === 0) return;

    hadActivityRef.current = true;
    setPdaState('q0');
    updateSimMode('scrambling');

    sceneRef.current.enqueueMoves(
      sequence.map((move) => ({
        move,
        durationMs: 145,
        tag: 'scramble',
      })),
    );
  }, [updateSimMode]);

  // Auto-Solve (POP one-by-one from PDA Stack)
  const handleAutoSolve = useCallback(() => {
    if (simModeRef.current !== 'idle' || !sceneRef.current) return;
    if (pdaStackRef.current.length === 0) return;

    const popOrder = [...pdaStackRef.current].reverse();
    setPdaState('q1');
    updateSimMode('solving');

    sceneRef.current.enqueueMoves(
      popOrder.map((move, idx) => ({
        move,
        durationMs: 255,
        tag: 'solve',
        stepIndex: idx,
      })),
    );
  }, [updateSimMode]);

  // Toggle Mealy Optimizer ON/OFF
  const handleToggleMealy = useCallback(() => {
    if (
      simModeRef.current === 'scrambling' ||
      simModeRef.current === 'solving'
    ) {
      return;
    }

    const nextEnabled = !mealyEnabledRef.current;
    mealyEnabledRef.current = nextEnabled;
    setMealyEnabled(nextEnabled);

    if (nextEnabled && pdaStackRef.current.length > 0) {
      const { compressed, savedCount } = compressStackWithMealy(
        pdaStackRef.current,
      );
      if (savedCount > 0) {
        pdaStackRef.current = compressed;
        setPdaStack(compressed);
        setTotalSavedMoves((prev) => prev + savedCount);

        const top =
          compressed.length > 0 ? compressed[compressed.length - 1] : null;
        setMealySnapshot({
          angleState: top ? quarterTurnsToAngle(getQuarterTurns(top)) : '0°',
          outputSymbol: top ?? 'ε (Cancelled)',
          eventType: top ? 'merge' : 'cancel',
          summary: `Compressed (-${savedCount} moves)`,
          savedCount,
        });

        if (compressed.length === 0 && simModeRef.current === 'idle') {
          setPdaState('q2');
          syncDfaToSolved();
        }
      } else {
        setMealySnapshot((prev) => ({
          ...prev,
          summary: 'Optimizer ON · Stack minimal',
        }));
      }
    } else if (!nextEnabled) {
      setMealySnapshot((prev) => ({
        ...prev,
        summary: 'Optimizer OFF (Raw stack)',
      }));
    }
  }, [syncDfaToSolved]);

  const handleResetView = useCallback(() => {
    sceneRef.current?.resetCamera();
  }, []);

  // 3D Scene Lifecycle Callbacks
  const handleMoveStart = useCallback((item: QueuedMove) => {
    if (item.tag === 'solve') {
      setActivePopMove(item.move);
    }
    if (dfaInSubgroupRef.current && isSubgroupDfaMove(item.move)) {
      setActiveDfaMove(item.move === 'U2' ? 'U' : 'R');
    }
  }, []);

  const handleMoveComplete = useCallback(
    (item: QueuedMove) => {
      setMoveCount((prev) => prev + 1);
      setActiveDfaMove(null);

      if (item.tag === 'solve') {
        const nextStack = pdaStackRef.current.slice(0, -1);
        pdaStackRef.current = nextStack;
        setPdaStack(nextStack);
        setActivePopMove(null);

        const nextTop =
          nextStack.length > 0 ? nextStack[nextStack.length - 1] : null;
        setMealySnapshot({
          angleState: nextTop
            ? quarterTurnsToAngle(getQuarterTurns(nextTop))
            : '0°',
          outputSymbol: item.move,
          eventType: 'pop',
          summary:
            nextStack.length === 0
              ? `POP ${item.move} → reached Z0`
              : `POP ${item.move}`,
          savedCount: 0,
        });

        if (dfaInSubgroupRef.current && isSubgroupDfaMove(item.move)) {
          const nextDfa = applyTransition(
            dfaStateRef.current,
            item.move === 'U2' ? 'U' : 'R',
          );
          dfaStateRef.current = nextDfa;
          setDfaState(nextDfa);
        } else if (!isSubgroupDfaMove(item.move)) {
          dfaInSubgroupRef.current = false;
          setDfaInSubgroup(false);
        }

        if (nextStack.length === 0) {
          syncDfaToSolved();
        }
        return;
      }

      // Manual or Scramble twist -> PUSH inverse + optional Mealy optimization
      const { nextStack, mealy } = pushInverseToPdaStack(
        pdaStackRef.current,
        item.move,
        mealyEnabledRef.current,
      );
      pdaStackRef.current = nextStack;
      setPdaStack(nextStack);
      setMealySnapshot(mealy);

      if (mealy.savedCount > 0) {
        setTotalSavedMoves((prev) => prev + mealy.savedCount);
      }

      if (nextStack.length === 0 && mealyEnabledRef.current) {
        syncDfaToSolved();
      } else if (dfaInSubgroupRef.current && isSubgroupDfaMove(item.move)) {
        const nextDfa = applyTransition(
          dfaStateRef.current,
          item.move === 'U2' ? 'U' : 'R',
        );
        dfaStateRef.current = nextDfa;
        setDfaState(nextDfa);
      } else {
        dfaInSubgroupRef.current = false;
        setDfaInSubgroup(false);
      }
    },
    [syncDfaToSolved],
  );

  const handleQueueEmpty = useCallback(() => {
    setActivePopMove(null);
    setActiveDfaMove(null);
    updateSimMode('idle');

    if (pdaStackRef.current.length === 0 && hadActivityRef.current) {
      setPdaState('q2');
      syncDfaToSolved();
    } else {
      setPdaState('q0');
    }
  }, [syncDfaToSolved, updateSimMode]);

  // Keyboard shortcuts: U/R/F/L/D/B (Shift = prime CCW, 2 = U2/R2 via buttons)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const faceMap: Record<string, 'U' | 'R' | 'F' | 'L' | 'D' | 'B'> = {
        u: 'U',
        r: 'R',
        f: 'F',
        l: 'L',
        d: 'D',
        b: 'B',
      };
      const face = faceMap[key];
      if (!face) return;

      const move: CubeRotationMove = e.shiftKey
        ? (`${face}'` as CubeRotationMove)
        : face;
      handleTwist(move);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTwist]);

  const isBusy = simMode === 'scrambling' || simMode === 'solving';
  const isStackEmpty = pdaStack.length === 0;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0F17] text-slate-100 lg:overflow-hidden">
      {/* Compact Unified Header */}
      <header className="flex items-center justify-between gap-4 px-4 sm:px-5 lg:px-6 py-2.5 border-b border-white/[0.08] shrink-0">
        <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
          Rubik&apos;s Cube Automata
        </h1>
        <p className="hidden sm:block text-xs text-slate-400 whitespace-nowrap truncate">
          Unified 3×3×3 Engine
          <span className="mx-2 text-slate-600" aria-hidden="true">
            ·
          </span>
          ⟨U2, R2⟩ DFA + PDA Stack + Mealy Optimizer
        </p>
      </header>

      {/* Main Unified Dashboard */}
      <main className="flex-1 min-h-0 p-3 lg:p-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1.06fr)_minmax(500px,1fr)] gap-3 lg:gap-4">
        {/* Left Zone: 3D Cube Viewport + Unified Controls */}
        <section
          aria-label="3D Rubik's Cube Stage"
          className="relative flex flex-col rounded-xl border border-white/[0.08] bg-[#0B0F17] overflow-hidden lg:min-h-0"
        >
          <div className="relative h-[300px] sm:h-[360px] lg:h-auto lg:flex-1 lg:min-h-0">
            <CubeViewport
              sceneRef={sceneRef}
              onMoveStart={handleMoveStart}
              onMoveComplete={handleMoveComplete}
              onQueueEmpty={handleQueueEmpty}
            />

            <div className="pointer-events-none absolute top-3 left-3.5 text-xs text-slate-400">
              Drag to orbit
              <span className="mx-1.5 text-slate-600" aria-hidden="true">
                ·
              </span>
              Scroll to zoom
            </div>

            <button
              type="button"
              onClick={handleResetView}
              title="Reset camera angle"
              className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-[#121824] border border-white/[0.1] text-xs font-medium text-slate-300 hover:text-white hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset View</span>
            </button>
          </div>

          {/* Unified Control Dock: <U2, R2> + Full 6-Face 90° + Scramble + Auto-Solve */}
          <div className="px-3 sm:px-4 py-2.5 bg-[#121824] border-t border-white/[0.08] space-y-2 shrink-0">
            {/* Row 1: <U2, R2> Subgroup Buttons + Scramble / Auto-Solve */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTwist('U2')}
                  disabled={isBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-[38px] rounded-lg bg-[#1A2232] hover:bg-[#222C40] disabled:opacity-45 disabled:pointer-events-none border border-sky-400/35 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <span className="font-mono-tabular text-sky-400">U2</span>
                  <span className="text-[11px] font-normal text-slate-300">
                    Top 180°
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTwist('R2')}
                  disabled={isBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] lg:min-h-[38px] rounded-lg bg-[#1A2232] hover:bg-[#222C40] disabled:opacity-45 disabled:pointer-events-none border border-amber-400/35 text-xs sm:text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <span className="font-mono-tabular text-amber-400">R2</span>
                  <span className="text-[11px] font-normal text-slate-300">
                    Right 180°
                  </span>
                </button>
              </div>

              <div className="flex flex-1 sm:flex-initial items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleScramble}
                  disabled={simMode !== 'idle'}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] lg:min-h-[38px] rounded-lg bg-[#1A2232] hover:bg-[#222C40] disabled:opacity-45 disabled:pointer-events-none border border-white/[0.12] text-xs sm:text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                >
                  <Shuffle className="w-3.5 h-3.5 text-slate-300" />
                  <span>Scramble</span>
                </button>

                <button
                  type="button"
                  onClick={handleAutoSolve}
                  disabled={simMode !== 'idle' || isStackEmpty}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] lg:min-h-[38px] rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:pointer-events-none text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  {simMode === 'solving' ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Solving…</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Auto-Solve</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Row 2: All 6 Faces 90° CW / CCW */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {FACE_METADATA.map((meta) => (
                <div
                  key={meta.face}
                  className="flex flex-col rounded-lg bg-[#0E131D] border border-white/[0.08] p-1 gap-1"
                >
                  <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-slate-400">
                    <span
                      className="w-2 h-2 rounded-[2px] border border-white/20 shrink-0"
                      style={{ backgroundColor: meta.colorHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{meta.label}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => handleTwist(meta.cw)}
                      disabled={isBusy}
                      title={`${meta.label} 90° clockwise`}
                      className="min-h-[36px] lg:min-h-[32px] rounded bg-[#1A2232] hover:bg-[#232E44] disabled:opacity-45 disabled:pointer-events-none border border-white/[0.08] font-mono-tabular text-xs font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      {meta.cw}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTwist(meta.ccw)}
                      disabled={isBusy}
                      title={`${meta.label} 90° counter-clockwise`}
                      className="min-h-[36px] lg:min-h-[32px] rounded bg-[#1A2232] hover:bg-[#232E44] disabled:opacity-45 disabled:pointer-events-none border border-white/[0.08] font-mono-tabular text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      {meta.ccw}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right Zone: Simultaneous Live Automata Engine Panel */}
        <div className="min-h-0 flex flex-col gap-3">
          {/* Top: Live Mealy Machine Optimizer Switch & State */}
          <MealyOptimizerBar
            enabled={mealyEnabled}
            onToggle={handleToggleMealy}
            disabled={isBusy}
            snapshot={mealySnapshot}
            totalSavedMoves={totalSavedMoves}
          />

          {/* Bottom: Side-by-side PDA Live Stack + 12-State DFA Cayley Graph */}
          <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-3">
            <PdaPanel
              pdaState={pdaState}
              stack={pdaStack}
              activePopMove={activePopMove}
              moveCount={moveCount}
            />

            <AutomataPanel
              currentState={dfaState}
              inSubgroup={dfaInSubgroup}
              isSolving={simMode === 'solving'}
              activeMove={activeDfaMove}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
