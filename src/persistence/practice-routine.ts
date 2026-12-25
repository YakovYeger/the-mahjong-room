import { createDailyPuzzle } from '../game/daily-puzzle';
import { readPuzzleResult } from '../game/puzzle-results';
import { tableAttemptKey, weeklyTableStars } from '../game/weekly-table-stars';
import { dailyTableReading } from '../game/table-reading-catalog';
import { tableReadingChoices, tableReadingPuzzle } from '../game/table-reading-puzzles';

export const charlestonCompleteKey = (date: string) => `mahjong-room:charleston-complete:v1:${date}`;
export function practiceCompletion(storage: Pick<Storage, 'getItem'>, date: string) {
  try {
    const puzzle = createDailyPuzzle(date);
    const table = dailyTableReading(date, date);
    const answer = storage.getItem(tableAttemptKey(date));
    const tableComplete = table ? tableReadingChoices(tableReadingPuzzle(table.level, table.scenario)).some(choice => choice.tile.id === answer) : false;
    return { date, complete: [Boolean(readPuzzleResult(storage, date, puzzle.rack.map(tile => tile.id), puzzle.version)), tableComplete, storage.getItem(charlestonCompleteKey(date)) === '1'],
      tableStars: weeklyTableStars(date, date, key => storage.getItem(key)).filter(day => day.earned).length };
  } catch { return { date, complete: [false, false, false], tableStars: 0 }; }
}
