// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QuickPlay } from '../app/play/quick-play';
import { QUICK_PROGRESS_KEY, quickChallenge } from '../src/game/quick-challenges';
import { tileLabel } from '../src/game/tiles';
import { GUEST_GAME_SESSION_KEY } from '../src/persistence/guest-session';

vi.hoisted(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe('quick-play journey', () => {
  it('allows a wrong answer to be retried, saves correct progress, and preserves the full-game save', async () => {
    localStorage.setItem(GUEST_GAME_SESSION_KEY, 'original-full-game');
    render(createElement(QuickPlay));
    const puzzle = quickChallenge(0);
    const wrong = puzzle.rack.find(tile => tile.id !== puzzle.answer.id)!;
    fireEvent.click((await screen.findAllByRole('button', { name: tileLabel(wrong) }))[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm discard' }));
    expect(screen.getByText('That tile fits your target.')).toBeTruthy();
    expect(localStorage.getItem(QUICK_PROGRESS_KEY)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    fireEvent.click(screen.getByRole('button', { name: tileLabel(puzzle.answer) }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm discard' }));
    expect(screen.getByText('13 useful tiles kept.')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(QUICK_PROGRESS_KEY)!)).toMatchObject({ step: 0, solved: true, completed: 1 });
    expect(localStorage.getItem(GUEST_GAME_SESSION_KEY)).toBe('original-full-game');
    fireEvent.click(screen.getByRole('button', { name: /Next challenge/ }));
    expect(screen.getByRole('heading', { name: 'Protect your pairs' })).toBeTruthy();
  });
  it('resumes the saved step and plays when browser storage is unavailable', async () => {
    localStorage.setItem(QUICK_PROGRESS_KEY, JSON.stringify({ version: 1, step: 1, completed: 1, solved: false }));
    const view = render(createElement(QuickPlay));
    await screen.findByRole('heading', { name: 'Protect your pairs' });
    view.unmount();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('blocked'); });
    render(createElement(QuickPlay));
    await screen.findByText(/Progress cannot be saved/);
    fireEvent.click(screen.getByRole('button', { name: tileLabel(quickChallenge(0).answer) }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm discard' }));
    expect(screen.getByRole('button', { name: /Next challenge/ })).toBeTruthy();
  });
});
