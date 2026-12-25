import { describe, expect, it } from 'vitest';
import { quickChallenge, initialQuickProgress, parseQuickProgress } from '../src/game/quick-challenges';
import { scorePreparedDiscard } from '../src/game/prepared-challenge';
import { decisionReplay } from '../src/game/solo-replay';
import { runBotAction } from '../src/game/bots';
import { simulateGame } from '../src/game/simulation';
import { createGame } from '../src/game/engine';
import { publicTurnCues } from '../src/table/public-turn-feedback';
import { parsePreferences } from '../src/accessibility/preferences';
import { parseGuestGameSession, saveGuestGameSession } from '../src/persistence/guest-session';

describe('prepared quick challenges', () => {
  it('uses original training hands, deterministic physical deals and exactly one best discard', () => {
    for (let index = 0; index < 3; index++) {
      const puzzle = quickChallenge(index);
      expect(puzzle).toEqual(quickChallenge(index));
      expect(puzzle.cardId).toBe('training-card');
      const ids = [...puzzle.game.wall, ...puzzle.game.players.flatMap(player => player.rack)].map(tile => tile.id);
      expect(ids).toHaveLength(152);
      expect(new Set(ids).size).toBe(152);
      expect(puzzle.rack.filter(tile => scorePreparedDiscard(puzzle, tile.id)?.matching === 13).map(tile => tile.id)).toEqual([puzzle.answer.id]);
      expect(scorePreparedDiscard(puzzle, 'not-a-tile')).toBeNull();
    }
  });
  it('restores only a valid progress cursor and rejects malformed or contradictory saves', () => {
    expect(parseQuickProgress('{')).toEqual(initialQuickProgress);
    expect(parseQuickProgress(JSON.stringify({ version: 1, step: 3, completed: 3, solved: true }))).toEqual(initialQuickProgress);
    expect(parseQuickProgress(JSON.stringify({ version: 1, step: 2, completed: 1, solved: false }))).toEqual(initialQuickProgress);
    const saved = { version: 1, step: 1, completed: 2, solved: true };
    expect(parseQuickProgress(JSON.stringify(saved))).toEqual(saved);
  });
});

describe('solo play style and replay compatibility', () => {
  it('lets a winning bot declare only in competitive play and leaves the input unchanged', () => {
    const puzzle = quickChallenge(0);
    const game = structuredClone(puzzle.game);
    const bot = game.players[1];
    const rack = game.players[0].rack;
    game.players[0].rack = bot.rack;
    bot.rack = [...rack.filter(tile => tile.id !== puzzle.answer.id), puzzle.needed];
    game.wall = game.wall.filter(tile => tile.id !== puzzle.needed.id);
    game.wall.push(puzzle.answer);
    game.turnIndex = 1;
    const original = structuredClone(game);
    expect(runBotAction(game, bot.id).winnerId).toBe(bot.id);
    const practice = runBotAction(game, bot.id, 'practice');
    expect(practice.winnerId).toBeNull();
    expect(practice.events.some(event => event.type === 'TILE_DISCARDED' && event.playerId === bot.id)).toBe(true);
    expect(game).toEqual(original);
  });
  it('finishes practice when a bot could otherwise expose its last concealed group', () => {
    const result = simulateGame(2080, 'practice');
    expect(result.invalid).toBe(false);
    expect(result.stalled).toBe(false);
    expect(result.state.phase).toBe('completed');
    expect([null, 'human']).toContain(result.state.winnerId);
  });
  it('deep-copies the replay and gives it a separate identity', () => {
    const game = quickChallenge(1).game;
    const original = structuredClone(game);
    const replay = decisionReplay(game);
    expect(replay.id).not.toBe(game.id);
    replay.players[0].rack.pop(); replay.wall.pop();
    expect(game).toEqual(original);
  });
  it('preserves legacy sessions and round-trips the optional play style and checkpoint', () => {
    const game = createGame(2026);
    const store = new Map<string, string>();
    const storage = { setItem: (key: string, value: string) => { store.set(key, value); } };
    const session = { game, gameNumber: 1, rackOrder: game.players[0].rack.map(tile => tile.id), manualTurns: 0, hintsRequested: 0, hintLevel: 0, review: false };
    const legacy = saveGuestGameSession(storage, session);
    expect(parseGuestGameSession(legacy)?.soloStyle).toBeUndefined();
    const updated = saveGuestGameSession(storage, { ...session, soloStyle: 'practice', replayCheckpoint: game });
    expect(parseGuestGameSession(updated)?.soloStyle).toBe('practice');
    expect(parseGuestGameSession(updated)?.replayCheckpoint).toEqual(game);
    expect(parseGuestGameSession({ ...updated, soloStyle: 'invalid' })).toBeNull();
    expect(parseGuestGameSession({ ...updated, replayCheckpoint: {} })).toBeNull();
  });
  it('adds sound and speed defaults to older preferences', () => {
    expect(parsePreferences('{"theme":"low-light"}')).toMatchObject({ theme: 'low-light', sound: 'off', speed: 'relaxed' });
  });
});

describe('public turn presentation', () => {
  it('does not expose drawn tile identities or replay older events', () => {
    const game = createGame(72);
    game.events.push({ type: 'TILE_DRAWN', sequence: 3, playerId: game.players[1].id, tileId: 'SECRET-DRAW' });
    game.events.push({ type: 'TILES_PASSED', sequence: 4, playerId: game.players[1].id, tileIds: ['SECRET-PASS'] });
    expect(publicTurnCues(game, 2)).toEqual([{ sequence: 3, playerId: game.players[1].id, label: `${game.players[1].name} draws a tile`, sound: 'draw' }]);
    expect(publicTurnCues(game, 3)).toEqual([]);
    expect(JSON.stringify(publicTurnCues(game, 0))).not.toContain('SECRET');
  });
});
