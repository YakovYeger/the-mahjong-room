// @vitest-environment jsdom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createGame } from '../src/game/engine';
import { PublicTurnFeedback } from '../src/table/public-turn-feedback';

const settings = vi.hoisted(() => ({ reducedMotion: false, preferences: { speed: 'relaxed', sound: 'off' } }));
const sound = vi.hoisted(() => vi.fn());
vi.mock('../src/accessibility/provider', () => ({ useAccessibility: () => settings }));
vi.mock('../src/table/tile-sound', () => ({ playTileSound: sound }));
let hidden = false;
beforeEach(() => { vi.useFakeTimers(); hidden = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); settings.reducedMotion = false; });
function turn() {
  const game = createGame(73);
  const tile = game.wall[0];
  return { ...game, eventSequence: 4, discards: [tile], events: [...game.events,
    { type: 'TILE_DRAWN' as const, sequence: 3, playerId: game.players[1].id, tileId: 'hidden-draw' },
    { type: 'TILE_DISCARDED' as const, sequence: 4, playerId: game.players[1].id, tileId: tile.id },
  ] };
}
it('sequences public cues, finishes within the cap, and deduplicates repeated snapshots', () => {
  const initial = createGame(73);
  const view = render(createElement(PublicTurnFeedback, { game: initial, active: true }));
  act(() => { vi.advanceTimersByTime(0); });
  view.rerender(createElement(PublicTurnFeedback, { game: turn(), active: true }));
  act(() => { vi.advanceTimersByTime(0); });
  expect(screen.getByRole('status').textContent).toContain('draws a tile');
  act(() => { vi.advanceTimersByTime(300); });
  expect(screen.getByRole('status').textContent).toContain('discards');
  expect(sound).toHaveBeenCalledTimes(2);
  view.rerender(createElement(PublicTurnFeedback, { game: turn(), active: true }));
  act(() => { vi.advanceTimersByTime(1200); });
  expect(screen.getByRole('status').textContent).toBe('');
  expect(sound).toHaveBeenCalledTimes(2);
});
it('drops queued effects when backgrounded and does not replay them on return', () => {
  const view = render(createElement(PublicTurnFeedback, { game: createGame(73), active: true }));
  view.rerender(createElement(PublicTurnFeedback, { game: turn(), active: true }));
  act(() => { vi.advanceTimersByTime(0); });
  hidden = true; fireEvent(document, new Event('visibilitychange'));
  act(() => { vi.advanceTimersByTime(1200); });
  expect(screen.getByRole('status').textContent).toBe('');
  hidden = false; fireEvent(document, new Event('visibilitychange'));
  view.rerender(createElement(PublicTurnFeedback, { game: turn(), active: true }));
  act(() => { vi.advanceTimersByTime(1200); });
  expect(sound).toHaveBeenCalledTimes(1);
});
it('uses only the latest cue when motion is reduced', () => {
  settings.reducedMotion = true;
  const view = render(createElement(PublicTurnFeedback, { game: createGame(73), active: true }));
  view.rerender(createElement(PublicTurnFeedback, { game: turn(), active: true }));
  act(() => { vi.advanceTimersByTime(0); });
  expect(screen.getByRole('status').textContent).toContain('discards');
  expect(sound).toHaveBeenCalledTimes(1);
});
