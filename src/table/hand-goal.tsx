'use client';

import { getCardProvider, type CardId } from '../game/cards';
import { arrangeHand, cardTileKey } from '../game/training-card';
import { createWall, tileLabel } from '../game/tiles';
import type { Exposure, HandCandidate, Tile } from '../game/types';
import { Button } from '../ui/button';

const samples = new Map(createWall().map(tile => [cardTileKey(tile), tile]));
export function HandGoal({ cardId, rack, exposures, candidates, followedId, onFollow, onBrowse, blockedHandIds = [] }: {
  blockedHandIds?: string[]; cardId?: CardId; rack: Tile[]; exposures: Exposure[]; candidates: HandCandidate[]; followedId: string | null;
  onFollow: (id: string) => void; onBrowse: () => void;
}) {
  const id = followedId ?? candidates.find(candidate => candidate.viable && !blockedHandIds.includes(candidate.handId))?.handId;
  const hand = getCardProvider(cardId).getHands().find(hand => hand.id === id);
  if (!hand) return <section className="hand-goal"><span>Find a new direction for your rack.</span><Button variant="ghost" onClick={onBrowse}>Choose a hand</Button></section>;
  const fit = arrangeHand([...rack, ...exposures.flatMap(set => set.tiles)], exposures, hand);
  const blocked = blockedHandIds.includes(hand.id);
  const missing = fit.groups.flatMap(group => {
    const count = group.slots.filter(tile => !tile).length;
    const sample = samples.get(group.required.tileKey);
    return count ? [`${count} ${sample ? tileLabel(sample) : group.required.tileKey}`] : [];
  });
  return <section className="hand-goal" aria-label="Your hand goal">
    <div><small>{followedId ? 'Following' : 'Suggested hand'}</small><strong>{hand.name}</strong><small role="status" aria-live="polite">{fit.groups.filter(group => group.slots.every(Boolean)).length} of {fit.groups.length} groups complete</small></div>
    <span className="goal-count" aria-label={`${fit.matchingTileIds.length} of 14 tiles fit`}>{fit.matchingTileIds.length}<small> / 14 fit</small></span>
    <details><summary>{fit.viable && !blocked ? 'See what’s missing' : 'This plan needs a change'}</summary><p>{blocked ? 'Visible tiles rule this plan out. Choose another hand.' : fit.viable ? missing.length ? `Missing: ${missing.join(' · ')}. A fit count is not a chance of winning.` : 'Every group fits. Check whether you can declare Mahjong.' : 'Your exposed sets conflict with this hand. Choose another hand.'}</p><p>{hand.teachingPoint}</p></details>
    {!followedId && <Button variant="ghost" onClick={() => onFollow(hand.id)}>Follow this hand</Button>}
    {followedId && <Button variant="ghost" onClick={onBrowse}>{!fit.viable || blocked ? 'Choose another hand' : 'Browse hands'}</Button>}
  </section>;
}
