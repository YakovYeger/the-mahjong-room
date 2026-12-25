import { advancePlayingBots } from './bots';
import { applyGameAction } from './engine';
import type { Tile } from './types';
import { dailyPuzzleRecipe } from './puzzle-catalog';
import { createPreparedPuzzle } from './prepared-challenge';
export { scorePreparedDiscard as scoreDailyDiscard } from './prepared-challenge';
export { puzzleDate } from './puzzle-catalog';

export function createDailyPuzzle(date: string) {
  const recipe = dailyPuzzleRecipe(date);
  return createPreparedPuzzle(recipe, recipe.version === 1 ? `daily-${date}` : `daily-v2-${date}`);
}
type DailyPuzzle = ReturnType<typeof createDailyPuzzle>;
export function playDailyDiscard(puzzle: DailyPuzzle, tile: Tile) {
  const move = applyGameAction(puzzle.game, 'human', { type: 'DISCARD_TILE', tileId: tile.id });
  return move.ok ? advancePlayingBots(move.state) : null;
}
