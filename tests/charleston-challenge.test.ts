import { describe, expect, it } from 'vitest';
import { challengeOpening, challengeProgress, passChallengeTiles } from '../src/game/charleston-challenge';
import { tileLabel } from '../src/game/tiles';

function pass(rack: ReturnType<typeof challengeOpening>, index: number, labels: string[]) {
  const remaining = [...rack];
  const ids = labels.map(label => {
    const tile = remaining.splice(remaining.findIndex(tile => tileLabel(tile) === label), 1)[0];
    expect(tileLabel(tile)).toBe(label);
    return tile.id;
  });
  const exchange = passChallengeTiles(rack, index, ids);
  expect(exchange).not.toBeNull();
  return exchange!;
}

describe('Stay or Switch', () => {
  it('opens with two live directions, then the right pass completes two groups for odds and winds', () => {
    const opening = challengeOpening();
    expect(challengeProgress(opening).map(({ fit, groups }) => [fit, groups])).toEqual([[7, 1], [6, 0]]);
    const result = pass(opening, 0, ['6 Bam', '6 Dot', 'White Dragon']);
    expect(result.received.map(tileLabel)).toEqual(['3 Bam', '5 Dot', 'East Wind']);
    expect(challengeProgress(result.rack).map(({ fit, groups }) => [fit, groups])).toEqual([[5, 1], [9, 2]]);
    expect(new Set([...opening, ...result.received].map(tile => tile.id)).size).toBe(17);
  });
});

it('lets either line meet the goal when replaying from the same across-pass rack', () => {
  const right = pass(challengeOpening(), 0, ['6 Bam', '6 Dot', 'White Dragon']);
  const acrossRun = pass(right.rack, 1, ['1 Bam', '3 Bam', '3 Bam']);
  const finishRun = pass(acrossRun.rack, 2, ['3 Bam', '3 Dot', '5 Dot']);
  expect(challengeProgress(finishRun.rack).map(({ reached }) => reached)).toEqual([true, false]);

  const acrossOdd = pass(right.rack, 1, ['7 Bam', '7 Bam', '8 Bam']);
  const finishOdd = pass(acrossOdd.rack, 2, ['Flower', '8 Bam', '7 Dot']);
  expect(challengeProgress(finishOdd.rack).map(({ reached }) => reached)).toEqual([false, true]);
  expect(acrossRun.received).toEqual(acrossOdd.received);
  expect(finishRun.received).toEqual(finishOdd.received);
  expect(passChallengeTiles(right.rack, 1, Array(3).fill(right.rack[0].id))).toBeNull();
});
