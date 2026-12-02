import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Shuffle, Sparkles } from 'lucide-react';
import {
  applyTransition,
  findShortestPathToSolved,
  generateScrambleSequence,
  type AutomataStateId,
  type MoveSymbol,
  type SolveStep,
} from './cube/automata';
import type { QueuedMove, RubikScene } from './cube/RubikScene';
import { CubeViewport } from './components/CubeViewport';
import {
  AutomataPanel,
  type SimulationMode,
} from './components/AutomataPanel';

const MANUAL_DURATION_MS = 400;
const SCRAMBLE_DURATION_MS = 190;
const SOLVE_DURATION_MS = 460;

export default function App() {
  const sceneRef = useRef<RubikScene | null>(null);

  const [currentState, setCurrentState] = useState<AutomataStateId>('q0');
  const currentStateRef = useRef<AutomataStateId>('q0');

  const [mode, setMode] = useState<SimulationMode>('idle');
  const modeRef = useRef<SimulationMode>('idle');

  const [activeMove, setActiveMove] = useState<MoveSymbol | null>(null);
  const [solveSteps, setSolveSteps] = useState<SolveStep[]>([]);
  const [activeSolveIndex, setActiveSolveIndex] = useState<number>(0);
  const [moveCount, setMoveCount] = useState<number>(0);

  const updateMode = useCallback((nextMode: SimulationMode) => {
    modeRef.current = nextMode;
    setMode(nextMode);
  }, []);

  const handleManualMove = useCallback(
    (move: MoveSymbol) => {
      if (modeRef.current === 'scrambling' || modeRef.current === 'solving') {
        return;
      }
      if (!sceneRef.current) return;

      updateMode('turning');
      sceneRef.current.enqueueMove({
        move,
        durationMs: MANUAL_DURATION_MS,
        tag: 'manual',
      });
    },
    [updateMode],
  );

  const handleScramble = useCallback(() => {
    if (modeRef.current !== 'idle' || !sceneRef.current) return;

    const sequence = generateScrambleSequence(currentStateRef.current, 5, 7);
    if (sequence.length === 0) return;

    setSolveSteps([]);
    setActiveSolveIndex(0);
    updateMode('scrambling');

    sceneRef.current.enqueueMoves(
      sequence.map((move) => ({
        move,
        durationMs: SCRAMBLE_DURATION_MS,
        tag: 'scramble',
      })),
    );
  }, [updateMode]);

  const handleAutoSolve = useCallback(() => {
    if (modeRef.current !== 'idle' || !sceneRef.current) return;
    if (currentStateRef.current === 'q0') return;

    const path = findShortestPathToSolved(currentStateRef.current);
    if (path.length === 0) return;

    setSolveSteps(path);
    setActiveSolveIndex(0);
    updateMode('solving');

    sceneRef.current.enqueueMoves(
      path.map((step, idx) => ({
        move: step.move,
        durationMs: SOLVE_DURATION_MS,
        tag: 'solve',
        stepIndex: idx,
      })),
    );
  }, [updateMode]);

  const handleResetView = useCallback(() => {
    sceneRef.current?.resetCamera();
  }, []);

  const handleMoveStart = useCallback((item: QueuedMove) => {
    setActiveMove(item.move);
    if (item.tag === 'solve' && typeof item.stepIndex === 'number') {
      setActiveSolveIndex(item.stepIndex);
    }
  }, []);

  const handleMoveComplete = useCallback((item: QueuedMove) => {
    const nextState = applyTransition(currentStateRef.current, item.move);
    currentStateRef.current = nextState;
    setCurrentState(nextState);
    setActiveMove(null);
    setMoveCount((prev) => prev + 1);
  }, []);

  const handleQueueEmpty = useCallback(() => {
    setActiveMove(null);
    setSolveSteps([]);
    setActiveSolveIndex(0);
    updateMode('idle');
  }, [updateMode]);

  // Keyboard shortcuts for U (U2) and R (R2)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'u') {
        handleManualMove('U');
      } else if (key === 'r') {
        handleManualMove('R');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleManualMove]);

  const isBusy = mode === 'scrambling' || mode === 'solving';
  const isSolved = currentState === 'q0';

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0F17] text-slate-100 lg:overflow-hidden">
      {/* Compact Header */}
      <header className="flex items-center justify-between gap-6 px-5 lg:px-7 py-3.5 border-b border-white/[0.08] shrink-0">
        <h1 className="font-display text-lg lg:text-xl font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
          Rubik&apos;s Cube Automata
        </h1>
        <p className="hidden sm:block text-xs text-slate-400 whitespace-nowrap truncate">
          3×3×3 Simulator
          <span className="mx-2 text-slate-600" aria-hidden="true">
            ·
          </span>
          Subgroup ⟨U2, R2⟩
          <span className="mx-2 text-slate-600" aria-hidden="true">
            ·
          </span>
          BFS Shortest Path Solver
        </p>
      </header>

      {/* Main Two-Zone Workspace */}
      <main className="flex-1 min-h-0 p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(380px,460px)] gap-4 lg:gap-6">
        {/* Left Zone: 3D Cube Viewport + Bottom Action Dock */}
        <section
          aria-label="3D Rubik's Cube Stage"
          className="relative flex flex-col min-h-[480px] lg:min-h-0 rounded-xl border border-white/[0.08] bg-[#0B0F17] overflow-hidden"
        >
          <div className="flex-1 min-h-0 relative">
            <CubeViewport
              sceneRef={sceneRef}
              onMoveStart={handleMoveStart}
              onMoveComplete={handleMoveComplete}
              onQueueEmpty={handleQueueEmpty}
            />

            {/* Subtle interaction hint in top-left corner */}
            <div className="pointer-events-none absolute top-3.5 left-4 text-xs text-slate-400">
              Drag to orbit
              <span className="mx-1.5 text-slate-600" aria-hidden="true">
                ·
              </span>
              Scroll to zoom
            </div>

            {/* Reset View affordance in top-right */}
            <button
              type="button"
              onClick={handleResetView}
              title="Reset camera angle"
              className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#121824] border border-white/[0.1] text-xs font-medium text-slate-300 hover:text-white hover:border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset View</span>
            </button>
          </div>

          {/* Bottom Control Bar */}
          <div className="px-4 py-3.5 bg-[#121824] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleManualMove('U')}
                disabled={isBusy}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#1A2232] hover:bg-[#222C40] disabled:opacity-45 disabled:pointer-events-none border border-sky-400/30 text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <span className="font-mono-tabular text-sky-400">U2</span>
                <span className="text-xs font-normal text-slate-300">
                  Top 180°
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleManualMove('R')}
                disabled={isBusy}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#1A2232] hover:bg-[#222C40] disabled:opacity-45 disabled:pointer-events-none border border-amber-400/30 text-sm font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <span className="font-mono-tabular text-amber-400">R2</span>
                <span className="text-xs font-normal text-slate-300">
                  Right 180°
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleScramble}
                disabled={mode !== 'idle'}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#1A2232] hover:bg-[#222C40] disabled:opacity-45 disabled:pointer-events-none border border-white/[0.12] text-sm font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
              >
                <Shuffle className="w-4 h-4 text-slate-300" />
                <span>Scramble</span>
              </button>

              <button
                type="button"
                onClick={handleAutoSolve}
                disabled={mode !== 'idle' || isSolved}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:pointer-events-none text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
              >
                {mode === 'solving' ? (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Solving…</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Auto-Solve</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Right Zone: Live Automata State Box (q0 to q11) */}
        <div className="min-h-0 flex flex-col">
          <AutomataPanel
            currentState={currentState}
            mode={mode}
            activeMove={activeMove}
            solveSteps={solveSteps}
            activeSolveIndex={activeSolveIndex}
            moveCount={moveCount}
          />
        </div>
      </main>
    </div>
  );
}
