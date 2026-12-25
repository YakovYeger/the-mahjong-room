import type { GameState } from './types';

/** A new, isolated game identity also keeps pinned hand preferences separate. */
export function decisionReplay(checkpoint: GameState): GameState {
  const replay = structuredClone(checkpoint);
  replay.id = `${checkpoint.id}:replay:${checkpoint.eventSequence}`;
  return replay;
}

/** Local game identities are not authentication credentials. */
export function newSoloGameId() {
  return globalThis.crypto?.randomUUID?.() ?? `solo-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
