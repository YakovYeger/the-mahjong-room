import type { CharlestonExchange } from './charleston-review';
import { tileLabel } from './tiles';
import { arrangeHand } from './training-card';
import type { HandDefinition, Tile } from './types';

export function previewCharlestonPass(rack: Tile[], selected: string[], hand: HandDefinition) {
  const before = arrangeHand(rack, [], hand);
  const kept = arrangeHand(rack.filter(tile => !selected.includes(tile.id)), [], hand);
  return {
    keptFit: kept.matchingTileIds.length,
    lostFit: before.matchingTileIds.length - kept.matchingTileIds.length,
    lostGroups: before.groups.filter((group, i) => group.slots.length > 1 &&
      group.slots.every(Boolean) && kept.groups[i].slots.some(tile => !tile)).length,
  };
}

export function explainCharlestonReceipt(rack: Tile[], exchange: CharlestonExchange, hand: HandDefinition) {
  const incoming = new Set(exchange.received.map(tile => tile.id));
  const kept = rack.filter(tile => !incoming.has(tile.id));
  const oldLayout = arrangeHand([...kept, ...exchange.sent], [], hand);
  const keptLayout = arrangeHand(kept, [], hand);
  const nextLayout = arrangeHand(rack, [], hand);
  const newGroups = nextLayout.groups.flatMap((group, i) => {
    if (group.slots.length < 2 || group.slots.some(tile => !tile) || oldLayout.groups[i].slots.every(Boolean)) return [];
    const natural = group.slots.find(tile => tile && tile.type.kind !== 'joker');
    return [natural ? `${tileLabel(natural)} ${group.required.kind}` : group.required.kind];
  });
  return {
    before: oldLayout.matchingTileIds.length,
    after: nextLayout.matchingTileIds.length,
    gained: nextLayout.matchingTileIds.length - keptLayout.matchingTileIds.length,
    newGroups,
  };
}
