// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SkillJourney } from '../app/journey/skill-journey';
import { initialJourneyProgress, JOURNEY_PROGRESS_KEY } from '../src/persistence/skill-journey-progress';
import { GUEST_GAME_SESSION_KEY } from '../src/persistence/guest-session';
import { QUICK_PROGRESS_KEY } from '../src/game/quick-challenges';

vi.hoisted(() => { vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
async function openJourney() {
  const button = await screen.findByRole('button', { name: /Start your journey|Continue your journey/ });
  await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false));
  fireEvent.click(button);
}

describe('skill journey interface', () => {
  it('connects two decisions, allows retry, and does not replace existing saves', async () => {
    localStorage.setItem(GUEST_GAME_SESSION_KEY, 'full-hand-checkpoint');
    localStorage.setItem(QUICK_PROGRESS_KEY, 'quick-play-checkpoint');
    render(createElement(SkillJourney));
    await openJourney();
    fireEvent.click(screen.getByRole('button', { name: 'Follow Evening Dots' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose this direction' }));
    expect(screen.getByRole('region', { name: 'Decision feedback' }).textContent).toContain('You have a direction.');
    fireEvent.click(screen.getByRole('button', { name: /See what happens next/ }));
    fireEvent.click(screen.getAllByRole('button', { name: '2 Dot' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm discard' }));
    expect(screen.getByRole('region', { name: 'Decision feedback' }).textContent).toContain('reduces the fit');
    expect(JSON.parse(localStorage.getItem(JOURNEY_PROGRESS_KEY)!).runs.direction).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    fireEvent.click(screen.getByRole('button', { name: 'North Wind' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm discard' }));
    expect(screen.getByRole('region', { name: 'Mission complete' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(JOURNEY_PROGRESS_KEY)!).completed).toEqual(['direction']);
    expect(localStorage.getItem(GUEST_GAME_SESSION_KEY)).toBe('full-hand-checkpoint');
    expect(localStorage.getItem(QUICK_PROGRESS_KEY)).toBe('quick-play-checkpoint');
    fireEvent.click(screen.getByRole('button', { name: /Next mission: Pass with a purpose/ }));
    expect(screen.getByRole('group', { name: 'Choose three tiles to pass' })).toBeTruthy();
  });

  it('resumes an out-of-order mission at the saved second decision', async () => {
    localStorage.setItem(JOURNEY_PROGRESS_KEY, JSON.stringify({ ...initialJourneyProgress(), activeMission: 'switch', runs: { switch: [['evening-dots']] } }));
    render(createElement(SkillJourney));
    await openJourney();
    expect(screen.getByRole('heading', { name: 'Know when to switch' })).toBeTruthy();
    expect(screen.getByText('New tiles. Stay or switch?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Twin Runs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm your decision' }));
    expect(screen.getByRole('region', { name: 'Mission complete' }).textContent).toContain('11 tiles');
  });

  it('returns to the map when another tab changes the progress being shown', async () => {
    render(createElement(SkillJourney));
    await openJourney();
    fireEvent.click(screen.getByRole('button', { name: 'Follow Evening Dots' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose this direction' }));
    localStorage.setItem(JOURNEY_PROGRESS_KEY, JSON.stringify({ ...initialJourneyProgress(), activeMission: 'switch', runs: { switch: [['evening-dots']] } }));
    fireEvent(window, new StorageEvent('storage', { key: JOURNEY_PROGRESS_KEY }));
    expect(screen.queryByRole('region', { name: 'Decision feedback' })).toBeNull();
    await openJourney();
    expect(screen.getByRole('heading', { name: 'Know when to switch' })).toBeTruthy();
    expect(screen.getByText('New tiles. Stay or switch?')).toBeTruthy();
  });

  it('keeps the missions playable when browser storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('blocked'); });
    render(createElement(SkillJourney));
    await screen.findByText(/This browser cannot save progress/);
    fireEvent.click(screen.getByRole('button', { name: /Play mission: Make a little magic/ }));
    fireEvent.click(screen.getByRole('button', { name: '1 Crak' }));
    fireEvent.click(screen.getByRole('button', { name: 'Exchange for the Joker' }));
    fireEvent.click(screen.getByRole('button', { name: /See what happens next/ }));
    expect(screen.getByRole('group', { name: 'Tiles you received' }).textContent).toContain('JOKER');
    fireEvent.click(screen.getByRole('button', { name: 'White Dragon' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm discard' }));
    expect(screen.getByRole('region', { name: 'Mission complete' })).toBeTruthy();
  });
});
