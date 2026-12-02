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

export function getMoveDescription(move: MoveSymbol): string {
  return move === 'U' ? 'Top 180°' : 'Right 180°';
}

/**
 * Computes the BFS shortest path from `startState` back to `q0` (Solved)
 * using the exact transition table.
 */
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

/**
 * Generates a random non-canceling scramble sequence of U2 and R2 moves
 * guaranteed to end on a scrambled state (never q0).
 */
export function generateScrambleSequence(
  currentState: AutomataStateId,
  minMoves = 5,
  maxMoves = 8,
): MoveSymbol[] {
  const length =
    minMoves + Math.floor(Math.random() * (maxMoves - minMoves + 1));
  const sequence: MoveSymbol[] = [];

  let simState = currentState;
  let nextMove: MoveSymbol = Math.random() < 0.5 ? 'U' : 'R';

  for (let i = 0; i < length; i++) {
    sequence.push(nextMove);
    simState = applyTransition(simState, nextMove);
    nextMove = nextMove === 'U' ? 'R' : 'U';
  }

  // Ensure the scramble never ends on q0 (Solved)
  if (simState === 'q0') {
    sequence.push(nextMove);
  }

  return sequence;
}
