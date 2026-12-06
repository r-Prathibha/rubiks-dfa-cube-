// ============================================================================
// 1. 12-State <U2, R2> Subgroup DFA
// ============================================================================

export const AUTOMATA_STATES = [
  'q0',
  'q1',
  'q2',
  'q3',
  'q4',
  'q5',
  'q6',
  'q7',
  'q8',
  'q9',
  'q10',
  'q11',
] as const;

export type AutomataStateId = (typeof AUTOMATA_STATES)[number];

export type MoveSymbol = 'U' | 'R';

export interface TransitionRule {
  U: AutomataStateId;
  R: AutomataStateId;
}

export const TRANSITION_TABLE: Record<AutomataStateId, TransitionRule> = {
  q0: { U: 'q1', R: 'q2' },
  q1: { U: 'q0', R: 'q3' },
  q2: { U: 'q4', R: 'q0' },
  q3: { U: 'q5', R: 'q1' },
  q4: { U: 'q2', R: 'q6' },
  q5: { U: 'q3', R: 'q7' },
  q6: { U: 'q8', R: 'q4' },
  q7: { U: 'q9', R: 'q5' },
  q8: { U: 'q6', R: 'q10' },
  q9: { U: 'q7', R: 'q11' },
  q10: { U: 'q11', R: 'q8' },
  q11: { U: 'q10', R: 'q9' },
};

/**
 * Ordering around the 12-cycle Cayley graph of <U2, R2> (~ D6):
 * q0 -(U)- q1 -(R)- q3 -(U)- q5 -(R)- q7 -(U)- q9 -(R)- q11 -(U)- q10 -(R)- q8 -(U)- q6 -(R)- q4 -(U)- q2 -(R)- q0
 */
export const CAYLEY_CYCLE_ORDER: AutomataStateId[] = [
  'q0',
  'q1',
  'q3',
  'q5',
  'q7',
  'q9',
  'q11',
  'q10',
  'q8',
  'q6',
  'q4',
  'q2',
];

export interface SolveStep {
  move: MoveSymbol;
  from: AutomataStateId;
  to: AutomataStateId;
}

export function applyTransition(
  state: AutomataStateId,
  move: MoveSymbol,
): AutomataStateId {
  return TRANSITION_TABLE[state][move];
}

export function getMoveNotation(move: MoveSymbol): 'U2' | 'R2' {
  return move === 'U' ? 'U2' : 'R2';
}

export function findShortestPathToSolved(
  startState: AutomataStateId,
): SolveStep[] {
  if (startState === 'q0') {
    return [];
  }

  const queue: Array<{ state: AutomataStateId; path: SolveStep[] }> = [
    { state: startState, path: [] },
  ];
  const visited = new Set<AutomataStateId>([startState]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const moves: MoveSymbol[] = ['U', 'R'];

    for (const move of moves) {
      const nextState = TRANSITION_TABLE[current.state][move];
      if (visited.has(nextState)) continue;

      const nextPath: SolveStep[] = [
        ...current.path,
        {
          move,
          from: current.state,
          to: nextState,
        },
      ];

      if (nextState === 'q0') {
        return nextPath;
      }

      visited.add(nextState);
      queue.push({ state: nextState, path: nextPath });
    }
  }

  return [];
}

// ============================================================================
// 2. Unified Cube Moves, PDA Stack & Z4 Mealy Machine Optimizer
// ============================================================================

export const FULL_CUBE_FACES = ['U', 'R', 'F', 'L', 'D', 'B'] as const;
export type FaceId = (typeof FULL_CUBE_FACES)[number];

export const QUARTER_TURN_MOVES = [
  'U',
  "U'",
  'R',
  "R'",
  'F',
  "F'",
  'L',
  "L'",
  'D',
  "D'",
  'B',
  "B'",
] as const;

export const HALF_TURN_MOVES = ['U2', 'R2', 'F2', 'L2', 'D2', 'B2'] as const;

export type QuarterTurnMove = (typeof QUARTER_TURN_MOVES)[number];
export type HalfTurnMove = (typeof HALF_TURN_MOVES)[number];
export type CubeRotationMove = QuarterTurnMove | HalfTurnMove;

export type PdaStateId = 'q0' | 'q1' | 'q2';
export type MealyAngleState = '0°' | '90°' | '180°' | '270°';

export interface MealySnapshot {
  angleState: MealyAngleState;
  outputSymbol: string;
  eventType: 'idle' | 'push' | 'merge' | 'cancel' | 'pop';
  summary: string;
  savedCount: number;
}

export interface FaceMeta {
  face: FaceId;
  label: string;
  colorHex: string;
  cw: QuarterTurnMove;
  ccw: QuarterTurnMove;
}

export const FACE_METADATA: FaceMeta[] = [
  { face: 'U', label: 'Top', colorHex: '#F8FAFC', cw: 'U', ccw: "U'" },
  { face: 'R', label: 'Right', colorHex: '#DC2626', cw: 'R', ccw: "R'" },
  { face: 'F', label: 'Front', colorHex: '#16A34A', cw: 'F', ccw: "F'" },
  { face: 'L', label: 'Left', colorHex: '#EA580C', cw: 'L', ccw: "L'" },
  { face: 'D', label: 'Bottom', colorHex: '#FACC15', cw: 'D', ccw: "D'" },
  { face: 'B', label: 'Back', colorHex: '#2563EB', cw: 'B', ccw: "B'" },
];

export function isSubgroupDfaMove(move: CubeRotationMove): boolean {
  return move === 'U2' || move === 'R2';
}

export function getMoveFace(move: CubeRotationMove): FaceId {
  return move[0] as FaceId;
}

export function getQuarterTurns(move: CubeRotationMove): 1 | 2 | 3 {
  if (move.endsWith('2')) return 2;
  if (move.endsWith("'")) return 3;
  return 1;
}

export function quarterTurnsToMove(
  face: FaceId,
  q: number,
): CubeRotationMove | null {
  const mod = ((q % 4) + 4) % 4;
  if (mod === 0) return null;
  if (mod === 1) return face as CubeRotationMove;
  if (mod === 2) return `${face}2` as CubeRotationMove;
  return `${face}'` as CubeRotationMove;
}

export function quarterTurnsToAngle(q: number): MealyAngleState {
  const mod = ((q % 4) + 4) % 4;
  if (mod === 0) return '0°';
  if (mod === 1) return '90°';
  if (mod === 2) return '180°';
  return '270°';
}

export function inverseCubeMove(move: CubeRotationMove): CubeRotationMove {
  const face = getMoveFace(move);
  const q = getQuarterTurns(move);
  return quarterTurnsToMove(face, 4 - q)!;
}

export function describeCubeMove(move: CubeRotationMove): string {
  const face = getMoveFace(move);
  const label = FACE_METADATA.find((f) => f.face === face)?.label ?? face;
  if (move.endsWith('2')) return `${label} 180°`;
  if (move.endsWith("'")) return `${label} 90° CCW`;
  return `${label} 90° CW`;
}

/**
 * Compresses an entire stack using the Z4 Mealy Machine rules:
 * consecutive same-face moves combine mod 4 (e.g., U + U -> U2, U + U + U -> U', U + U' -> Cancelled).
 */
export function compressStackWithMealy(stack: CubeRotationMove[]): {
  compressed: CubeRotationMove[];
  savedCount: number;
} {
  const result: CubeRotationMove[] = [];
  let savedCount = 0;

  for (const move of stack) {
    if (result.length === 0) {
      result.push(move);
      continue;
    }

    const top = result[result.length - 1];
    if (getMoveFace(top) !== getMoveFace(move)) {
      result.push(move);
      continue;
    }

    const face = getMoveFace(top);
    const sumQ = (getQuarterTurns(top) + getQuarterTurns(move)) % 4;
    const merged = quarterTurnsToMove(face, sumQ);

    result.pop();
    if (merged === null) {
      savedCount += 2;
    } else {
      result.push(merged);
      savedCount += 1;
    }
  }

  return { compressed: result, savedCount };
}

/**
 * Pushes the inverse of `executedMove` onto the PDA stack.
 * When `mealyEnabled` is true, runs the Mealy Machine Optimizer on the stack top
 * and reports the live Mealy angle state (0°, 90°, 180°, 270°) and output symbol.
 */
export function pushInverseToPdaStack(
  stack: CubeRotationMove[],
  executedMove: CubeRotationMove,
  mealyEnabled: boolean,
): { nextStack: CubeRotationMove[]; mealy: MealySnapshot } {
  const inverseMove = inverseCubeMove(executedMove);
  const invQ = getQuarterTurns(inverseMove);

  if (!mealyEnabled) {
    const nextStack = [...stack, inverseMove];
    return {
      nextStack,
      mealy: {
        angleState: quarterTurnsToAngle(invQ),
        outputSymbol: inverseMove,
        eventType: 'push',
        summary: `PUSH ${inverseMove} (raw, optimizer OFF)`,
        savedCount: 0,
      },
    };
  }

  const next = [...stack];
  if (next.length > 0 && getMoveFace(next[next.length - 1]) === getMoveFace(inverseMove)) {
    const top = next[next.length - 1];
    const face = getMoveFace(top);
    const sumQ = (getQuarterTurns(top) + invQ) % 4;
    const merged = quarterTurnsToMove(face, sumQ);

    next.pop();

    if (merged === null) {
      return {
        nextStack: next,
        mealy: {
          angleState: '0°',
          outputSymbol: 'ε (Cancelled)',
          eventType: 'cancel',
          summary: `${top} + ${inverseMove} → Cancelled`,
          savedCount: 2,
        },
      };
    }

    next.push(merged);
    return {
      nextStack: next,
      mealy: {
        angleState: quarterTurnsToAngle(sumQ),
        outputSymbol: merged,
        eventType: 'merge',
        summary: `${top} + ${inverseMove} → ${merged}`,
        savedCount: 1,
      },
    };
  }

  next.push(inverseMove);
  return {
    nextStack: next,
    mealy: {
      angleState: quarterTurnsToAngle(invQ),
      outputSymbol: inverseMove,
      eventType: 'push',
      summary: `PUSH ${inverseMove} (inverse of ${executedMove})`,
      savedCount: 0,
    },
  };
}

/**
 * Generates a multi-face scramble sequence across all 6 faces
 * guaranteed to leave a non-empty reduced PDA stack.
 */
export function generateUnifiedScramble(
  existingStack: CubeRotationMove[],
  minMoves = 8,
  maxMoves = 11,
): CubeRotationMove[] {
  const targetLen =
    minMoves + Math.floor(Math.random() * (maxMoves - minMoves + 1));
  const candidatesPool: CubeRotationMove[] = [
    ...QUARTER_TURN_MOVES,
    'U2',
    'R2',
  ];

  const sequence: CubeRotationMove[] = [];
  let lastFace: FaceId | null = null;
  let simStack = [...existingStack];

  for (let i = 0; i < targetLen; i++) {
    const candidates = candidatesPool.filter(
      (m) => getMoveFace(m) !== lastFace,
    );
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    sequence.push(chosen);
    lastFace = getMoveFace(chosen);
    simStack = pushInverseToPdaStack(simStack, chosen, true).nextStack;
  }

  if (simStack.length === 0) {
    const candidates = QUARTER_TURN_MOVES.filter(
      (m) => getMoveFace(m) !== lastFace,
    );
    sequence.push(candidates[0]);
  }

  return sequence;
}
