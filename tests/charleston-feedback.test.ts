import { expect, it } from 'vitest';
import { challengeOpening, challengeProgress, passChallengeTiles } from '../src/game/charleston-challenge';
import { explainCharlestonReceipt, previewCharlestonPass } from '../src/game/charleston-feedback';
import { tileLabel } from '../src/game/tiles';

it('warns before passing a finished pair and identifies the groups made by incoming tiles', () => {
  const rack = challengeOpening();
  const [run, odds] = challengeProgress(rack);
  const pair = rack.filter(tile => tileLabel(tile) === '7 Bam');
  expect(previewCharlestonPass(rack, pair.map(tile => tile.id), run.hand)).toEqual({ keptFit: 5, lostFit: 2, lostGroups: 1 });

  const sent = rack.filter(tile => ['6 Bam', '6 Dot', 'White Dragon'].includes(tileLabel(tile)));
  const exchange = passChallengeTiles(rack, 0, sent.map(tile => tile.id))!;
  const review = explainCharlestonReceipt(exchange.rack, { sent, received: exchange.received }, odds.hand);
  expect(review).toEqual({ before: 6, after: 9, gained: 3, newGroups: ['3 Bam pung', '5 Dot pair'] });
});
