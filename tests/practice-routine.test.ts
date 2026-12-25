import { describe, expect, it } from 'vitest';
import { practiceCompletion, charlestonCompleteKey } from '../src/persistence/practice-routine';
import { createDailyPuzzle } from '../src/game/daily-puzzle';
import { savePuzzleResult } from '../src/game/puzzle-results';
import { tableAttemptKey } from '../src/game/weekly-table-stars';
import { dailyTableReading } from '../src/game/table-reading-catalog';
import { tableReadingChoices, tableReadingPuzzle } from '../src/game/table-reading-puzzles';

describe('daily practice routine', () => {
  it('reads existing puzzle results and stars and isolates completion by UTC date', () => {
    const date = '2026-12-24';
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    const puzzle = createDailyPuzzle(date);
    savePuzzleResult(storage, date, puzzle.answer.id, puzzle.version);
    const entry = dailyTableReading(date, date)!;
    const choices = tableReadingChoices(tableReadingPuzzle(entry.level, entry.scenario));
    const best = [...choices].sort((a, b) => a.score - b.score)[0];
    storage.setItem(tableAttemptKey(date), best.tile.id);
    storage.setItem(charlestonCompleteKey(date), '1');
    expect(practiceCompletion(storage, date)).toMatchObject({ complete: [true, true, true] });
    expect(practiceCompletion(storage, date).tableStars).toBeGreaterThan(0);
    expect(practiceCompletion(storage, '2026-12-25').complete).toEqual([false, false, false]);
  });
  it('recovers from blocked storage and ignores invalid attempt identities', () => {
    expect(practiceCompletion({ getItem: () => { throw Error('blocked'); } }, '2026-12-25').complete).toEqual([false, false, false]);
    expect(practiceCompletion({ getItem: () => 'not-a-tile' }, '2026-12-25').complete).toEqual([false, false, false]);
  });
});
