import { getCardProvider } from './cards';
import { charlestonShuffleCardId } from './charleston-shuffle';
import { createWall } from './tiles';
import { arrangeHand, cardTileKey } from './training-card';
import type { Tile } from './types';

const card = getCardProvider(charlestonShuffleCardId);
const featured = [
  { label: 'Build the run', line: 'Consecutive Run · 8', id: 'photo-2025-26:flower-any:2/bamboo-6:1/bamboo-7:2/bamboo-8:3/dots-6:1/dots-7:2/dots-8:3' },
  { label: 'Keep odds and winds', line: '13579 · 7', id: 'photo-2025-33:bamboo-1:2/bamboo-3:3/wind-north:1/wind-east:1/wind-west:1/wind-south:1/dots-3:3/dots-5:2' },
].map(({ id, ...choice }) => {
  const hand = card.getHands().find(item => item.id === id);
  if (!hand) throw new Error(`Missing Charleston challenge pattern: ${id}`);
  return { ...choice, hand };
});

export const challengeGoal = { fit: 10, groups: 2 } as const;

const wall = createWall();
function take(key: string) {
  const index = wall.findIndex(tile => cardTileKey(tile) === key);
  if (index < 0) throw new Error(`Missing Charleston challenge tile: ${key}`);
  return wall.splice(index, 1)[0];
}

const opening = [
  'bamboo-6', 'bamboo-7', 'bamboo-7', 'bamboo-8', 'dots-6', 'dots-7', 'dots-8',
  'bamboo-1', 'bamboo-3', 'bamboo-3', 'dots-3', 'dots-5', 'wind-north', 'dragon-white',
].map(take);
const arrivals = [
  ['bamboo-3', 'dots-5', 'wind-east'],
  ['flower-any', 'bamboo-8', 'dots-7'],
  ['flower-any', 'bamboo-8', 'wind-south'],
].map(packet => packet.map(take));

export function challengeOpening(): Tile[] {
  return [...opening];
}

export function passChallengeTiles(rack: Tile[], index: number, ids: string[]) {
  const received = arrivals[index];
  const selected = new Set(ids);
  if (!received || ids.length !== 3 || selected.size !== 3) return null;
  const outgoing = rack.filter(tile => selected.has(tile.id));
  if (outgoing.length !== 3 || outgoing.some(tile => tile.type.kind === 'joker')) return null;
  if (received.some(tile => rack.some(held => held.id === tile.id))) return null;
  return { rack: [...rack.filter(tile => !selected.has(tile.id)), ...received], received: [...received] };
}

export function challengeProgress(rack: Tile[]) {
  return featured.map(choice => {
    const layout = arrangeHand(rack, [], choice.hand);
    const fit = layout.matchingTileIds.length;
    const groups = layout.groups.filter(group => group.slots.length >= 2 && group.slots.every(tile => tile !== null)).length;
    return { ...choice, fit, groups, reached: fit >= challengeGoal.fit && groups >= challengeGoal.groups };
  });
}
