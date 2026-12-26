import { applyGameAction, createGame, getLegalJokerExchangeOptions } from './engine';
import { analyzeDiscardDeadHand, arrangeHand, cardTileKey, TrainingCardProvider } from './training-card';
import { createWall, tileLabel } from './tiles';
import { previewCharlestonPass } from './charleston-feedback';
import type { Exposure, GameAction, GameState, HandDefinition, Tile } from './types';

export const journeyMissions = [
  { id: 'direction', title: 'Find your direction', skill: 'Choose a hand', mark: '◇', description: 'Compare two promising plans, then choose a tile you can spare.' },
  { id: 'pairs', title: 'Pass with a purpose', skill: 'Protect natural pairs', mark: '↔', description: 'Make a real Charleston tradeoff, then protect what arrives.' },
  { id: 'switch', title: 'Know when to switch', skill: 'Reconsider your plan', mark: '→', description: 'Read your new tiles before committing to your first idea.' },
  { id: 'joker', title: 'Make a little magic', skill: 'Redeem a Joker', mark: '✦', description: 'Spot a legal exchange and put your new flexibility to work.' },
  { id: 'defense', title: 'Read the room', skill: 'Use public clues', mark: '▤', description: 'Read exposed sets, then reconsider when more tiles appear.' },
] as const;
export type JourneyMissionId = typeof journeyMissions[number]['id'];
export const journeyMissionIds: readonly JourneyMissionId[] = journeyMissions.map(mission => mission.id);
export type MissionAnswers = string[][];
export interface MissionChoice { id: string; label: string; hand?: HandDefinition }
export interface MissionReceipt { title: string; sent?: Tile[]; received?: Tile[] }
export interface MissionFrame {
  game: GameState;
  kind: 'plan' | 'tiles' | 'verdict';
  prompt: string;
  hint: string;
  selectCount: number;
  action: string;
  choices: MissionChoice[];
  target?: HandDefinition;
  publicPattern?: HandDefinition;
  receipt?: MissionReceipt;
  allowedTileIds?: string[];
}
export interface MissionFeedback { correct: boolean; title: string; body: string }

const hands = TrainingCardProvider.getHands();
const hand = (id: string) => {
  const value = hands.find(item => item.id === id);
  if (!value) throw new Error(`Missing original journey hand: ${id}`);
  return value;
};
const repeat = (key: string, count: number) => Array.from({ length: count }, () => key);

/** All visible tiles, concealed racks and reserved arrivals come from one deck. */
function deal(id: JourneyMissionId, rackKeys: string[], options: { arrival?: string[]; sets?: { key: string; count: number; joker?: boolean }[]; reserve?: string[] } = {}) {
  const pool = createWall();
  const take = (key: string) => {
    const index = pool.findIndex(tile => cardTileKey(tile) === key);
    if (index < 0) throw new Error(`Too many ${key} tiles in journey ${id}.`);
    return pool.splice(index, 1)[0];
  };
  const game = createGame({ id: `journey-v1-${id}`, seed: 9271, cardId: 'training-card' });
  game.phase = 'playing';
  game.players[0].rack = rackKeys.map(take);
  const arrival = (options.arrival ?? []).map(take);
  const reserve = (options.reserve ?? []).map(take);
  game.players[1].exposures = (options.sets ?? []).map((set, index): Exposure => ({
    id: `journey-set-${index}`, kind: set.count === 3 ? 'pung' : 'kong', calledFromPlayerId: game.players[2].id,
    tiles: [...repeat(set.key, set.count - Number(Boolean(set.joker))).map(take), ...(set.joker ? [take('joker')] : [])],
  }));
  for (let index = 1; index < 4; index++) {
    const player = game.players[index];
    const packet = index === 3 ? arrival : [];
    player.rack = [...packet, ...pool.splice(0, 13 - player.exposures.flatMap(set => set.tiles).length - packet.length)];
  }
  game.wall = [...pool, ...reserve];
  return { game, arrival, reserve };
}

function checkedAction(game: GameState, playerId: string, action: GameAction) {
  const result = applyGameAction(game, playerId, action);
  if (!result.ok) throw new Error(result.violation.message);
  return result.state;
}

/** A prepared first right pass, resolved through the same rules as full play. */
function passPacket(game: GameState, outgoing: string[], arrival: Tile[]) {
  let next: GameState = { ...game, phase: 'charleston' };
  for (let index = 0; index < 4; index++) {
    const ids = index === 0 ? outgoing : index === 3 ? arrival.map(tile => tile.id)
      : next.players[index].rack.filter(tile => tile.type.kind !== 'joker').slice(0, 3).map(tile => tile.id);
    next = checkedAction(next, next.players[index].id, { type: 'PASS_TILES', tileIds: ids });
  }
  return next;
}

const directionKeys = [
  ...repeat('dots-2', 2), ...repeat('dots-4', 2), ...repeat('dots-6', 2), 'dots-8',
  'dots-3', 'dots-5', 'dots-7', ...repeat('wind-east', 2), 'wind-north', 'joker',
];
const pairsKeys = [
  ...[1, 2, 3, 4, 5].flatMap(rank => repeat(`bamboo-${rank}`, 2)), ...repeat('flower-any', 2), 'joker', 'dragon-white',
];
const switchKeys = [
  ...repeat('dots-2', 3), ...repeat('dots-4', 2), ...repeat('dots-6', 2), ...repeat('dots-8', 2), ...repeat('wind-east', 2), 'dots-3', 'dots-5', 'wind-north',
];
const jokerKeys = [
  ...repeat('dots-2', 3), ...repeat('dots-4', 3), ...repeat('dots-6', 2), ...repeat('dots-8', 2), ...repeat('wind-east', 2), 'characters-1', 'dragon-white',
];
const defenseKeys = [
  'dragon-white', 'dragon-green', ...repeat('dots-2', 2), ...repeat('dots-4', 2), ...repeat('dots-6', 2), ...repeat('dots-8', 2), ...repeat('wind-east', 2), 'flower-any', 'wind-north',
];

export function missionFrame(id: JourneyMissionId, answers: MissionAnswers = []): MissionFrame {
  const step = Math.min(answers.length, 1);
  if (id === 'direction') {
    const { game } = deal(id, directionKeys);
    const choices = [hand('evening-dots'), hand('twin-runs')].map(hand => ({ id: hand.id, label: `Follow ${hand.name}`, hand }));
    return step === 0 ? { game, kind: 'plan', prompt: 'Which direction will you follow?', hint: 'Both plans use useful tiles. Compare their groups, then pick a direction.', selectCount: 1, action: 'Choose this direction', choices }
      : { game, kind: 'tiles', prompt: 'Make room for your plan.', hint: 'Keep every tile that fits your chosen hand. Choose one tile outside that pattern.', target: hand(answers[0][0]), selectCount: 1, action: 'Confirm discard', choices: [] };
  }
  if (id === 'pairs') {
    const { game, arrival } = deal(id, pairsKeys, { arrival: ['bamboo-6', 'bamboo-6', 'flower-any'] });
    const target = hand('garden-path');
    if (step === 0) return { game: { ...game, phase: 'charleston' }, kind: 'tiles', prompt: 'Pass three. Protect as many pairs as you can.', hint: 'Jokers stay with you. One pair must go: send both tiles of it together with your spare White Dragon, rather than breaking two pairs.', target, selectCount: 3, action: 'Confirm pass', choices: [] };
    const next = passPacket(game, answers[0], arrival);
    return { game: { ...next, phase: 'playing' }, kind: 'tiles', prompt: 'A new pair has arrived. What can you spare?', hint: 'Later, at your discard: protect the natural pairs. A Joker cannot fill a pair in Garden Path.', target, selectCount: 1, action: 'Confirm discard', choices: [], receipt: { title: 'Your right pass brought a pair of 6 Bams.', sent: game.players[0].rack.filter(tile => answers[0].includes(tile.id)), received: arrival } };
  }
  if (id === 'switch') {
    const { game, arrival } = deal(id, switchKeys, { arrival: ['dots-5', 'dots-7', 'dots-7'] });
    const choices = [hand('evening-dots'), hand('twin-runs')].map(hand => ({ id: hand.id, label: step === 0 ? `Start with ${hand.name}` : hand.id === 'evening-dots' ? 'Stay with Evening Dots' : 'Switch to Twin Runs', hand }));
    if (step === 0) return { game, kind: 'plan', prompt: 'Which plan uses more of this opening rack?', hint: 'For this exercise, compare how many tiles fit each pattern. A higher fit count is a clue, not a winning probability.', selectCount: 1, action: 'Choose your starting plan', choices };
    const sent = game.players[0].rack.filter(tile => cardTileKey(tile) === 'dots-2');
    return { game: passPacket(game, sent.map(tile => tile.id), arrival), kind: 'plan', prompt: 'New tiles. Stay or switch?', hint: 'Recount the tiles that fit. Which plan now uses more of your rack?', selectCount: 1, action: 'Confirm your decision', choices, receipt: { title: 'You passed three 2 Dots and received these tiles.', sent, received: arrival } };
  }
  if (id === 'joker') {
    const { game } = deal(id, jokerKeys, { sets: [{ key: 'characters-1', count: 3, joker: true }] });
    const target = hand('evening-dots');
    if (step === 0) return { game, kind: 'tiles', prompt: 'Which tile can redeem Mara’s Joker?', hint: 'You have drawn and it is your turn. Replace an exposed Joker with the matching natural tile.', target, selectCount: 1, action: 'Exchange for the Joker', choices: [] };
    const option = getLegalJokerExchangeOptions(game, 'human').find(option => option.rackTile.id === answers[0][0]);
    if (!option) throw new Error('The saved Joker exchange is unavailable.');
    const next = checkedAction(game, 'human', { type: 'EXCHANGE_JOKER', exposureOwnerId: option.owner.id, exposureId: option.exposure.id, rackTileId: option.rackTile.id, jokerTileId: option.joker.id });
    return { game: next, kind: 'tiles', prompt: 'Make your new flexibility count.', hint: 'The Joker can help a pung. Keep the tiles that fit Evening Dots and discard a tile outside the pattern.', target, selectCount: 1, action: 'Confirm discard', choices: [], receipt: { title: 'A legal exchange. The Joker is now in your rack.', sent: [option.rackTile], received: [option.joker] } };
  }
  const { game, reserve } = deal('defense', defenseKeys, { sets: [{ key: 'characters-1', count: 3 }, { key: 'characters-2', count: 3 }], reserve: repeat('dragon-white', 3) });
  if (step === 0) return { game, kind: 'tiles', prompt: 'Which discard fits fewer of Mara’s possible lines?', hint: 'Use only the exposed sets and the original Training Card. Compare the White Dragon and Green Dragon; fewer compatible lines does not guarantee safety.', selectCount: 1, action: 'Choose a discard', choices: [], publicPattern: hand('crak-ladder'), allowedTileIds: game.players[0].rack.filter(tile => tile.type.kind === 'dragon').map(tile => tile.id) };
  // Advance the prepared public story with legal draws, discards and passes.
  const resolvePasses = (state: GameState) => {
    let next = state;
    while (next.callWindow) {
      const window = next.callWindow;
      const responder = next.players.find(player => player.id !== window.discardedByPlayerId && !window.responses[player.id]);
      if (!responder) throw new Error('The prepared claim window cannot resolve.');
      next = checkedAction(next, responder.id, { type: 'PASS_ON_DISCARD' });
    }
    return next;
  };
  let later = resolvePasses(checkedAction(game, 'human', { type: 'DISCARD_TILE', tileId: answers[0][0] }));
  for (let index = 0; index < 3; index++) {
    const actor = later.players[later.turnIndex];
    const drawn = later.wall.at(-1)!;
    if (!reserve.some(tile => tile.id === drawn.id)) throw new Error('The prepared public receipt changed.');
    later = checkedAction(later, actor.id, { type: 'DRAW_TILE' });
    later = resolvePasses(checkedAction(later, actor.id, { type: 'DISCARD_TILE', tileId: drawn.id }));
  }
  later = checkedAction(later, 'human', { type: 'DRAW_TILE' });
  return { game: later, kind: 'verdict', prompt: 'Three White Dragons have now been discarded.', hint: 'The possible Training Card line needs a natural White Dragon pair. The fourth White Dragon is in your rack. Can that pair still be made?', selectCount: 1, action: 'Read the new evidence', publicPattern: hand('crak-ladder'), choices: [{ id: 'ruled-out', label: 'That line is ruled out' }, { id: 'still-live', label: 'A Joker can complete that pair' }], receipt: { title: 'After your discard, three White Dragons appeared.' } };
}

export function missionFit(game: GameState, target: HandDefinition) {
  const player = game.players[0];
  return arrangeHand([...player.rack, ...player.exposures.flatMap(set => set.tiles)], player.exposures, target);
}

/** Hidden opponent racks and wall order never participate in this analysis. */
export function defenseLines(game: GameState, tileId: string) {
  const tile = game.players[0].rack.find(tile => tile.id === tileId);
  if (!tile) return [];
  const opponent = game.players[1];
  const unavailable = [...game.discards, ...game.players[0].rack.filter(tile => tile.id !== tileId), ...game.players.slice(2).flatMap(player => player.exposures.flatMap(set => set.tiles))];
  const possible = new Set(analyzeDiscardDeadHand(opponent.exposures, unavailable, hands).possibleHandIds);
  return hands.filter(hand => possible.has(hand.id) && arrangeHand([], opponent.exposures, hand).groups.some(group => !group.exposed && group.required.tileKey === cardTileKey(tile)));
}

export function gradeMission(id: JourneyMissionId, answers: MissionAnswers, selected: string[]): MissionFeedback {
  if (answers.length > 1) return { correct: false, title: 'Mission already complete', body: 'Replay this mission to make another choice.' };
  const frame = missionFrame(id, answers);
  const fail = (body: string): MissionFeedback => ({ correct: false, title: 'Take another look.', body });
  const pass = (title: string, body: string): MissionFeedback => ({ correct: true, title, body });
  if (selected.length !== frame.selectCount || new Set(selected).size !== selected.length) return fail(`Choose exactly ${frame.selectCount} ${frame.selectCount === 1 ? 'option' : 'different tiles'}.`);
  if (frame.kind !== 'tiles') {
    const choice = frame.choices.find(choice => choice.id === selected[0]);
    if (!choice) return fail('Choose one of the pictured options.');
    if (id === 'defense') return choice.id === 'ruled-out' ? pass('The public evidence changed the picture.', 'Only one White Dragon remains outside the discard pile. A pair needs two natural tiles; Jokers cannot fill it. This rules out the pictured Training Card line, not every risk at a real table.') : fail('Jokers can fill groups of three or more, but never a single or pair. Count the natural White Dragons still available.');
    const fit = missionFit(frame.game, choice.hand!).matchingTileIds.length;
    if (id === 'direction') return pass('You have a direction.', `${choice.hand!.name} uses ${fit} of these tiles. Both suggested plans are viable; now protect your choice with a discard.`);
    const other = frame.choices.find(other => other.id !== choice.id)!;
    const otherFit = missionFit(frame.game, other.hand!).matchingTileIds.length;
    return fit > otherFit ? pass(answers.length ? 'A good time to change direction.' : 'A promising opening.', `${choice.hand!.name} now fits ${fit} tiles, compared with ${otherFit} for ${other.hand!.name}. ${answers.length ? 'Revisit a plan when new tiles give you a stronger fit.' : 'Keep watching: your next receipt can change the picture.'}`)
      : fail(`${choice.hand!.name} fits ${fit} tiles; ${other.hand!.name} fits ${otherFit}. This exercise asks for the higher fit now, rather than predicting which hand will win.`);
  }
  const rack = frame.game.players[0].rack;
  if (!selected.every(id => rack.some(tile => tile.id === id)) || frame.allowedTileIds && !selected.every(id => frame.allowedTileIds!.includes(id))) return fail('Choose from the available tiles in this rack.');
  if (id === 'pairs' && answers.length === 0) {
    if (rack.some(tile => selected.includes(tile.id) && tile.type.kind === 'joker')) return fail('Jokers stay in your rack during the Charleston. Choose three natural tiles.');
    const preview = previewCharlestonPass(rack, selected, frame.target!);
    return preview.lostFit === 2 && preview.lostGroups === 1 ? pass('One tradeoff. Five pairs protected.', 'You passed your spare tile with one whole pair, keeping more complete pairs than splitting two groups. Now read the incoming tiles before choosing again.')
      : fail(`This pass gives away ${preview.lostFit} matching tiles and breaks ${preview.lostGroups} pairs. Try the spare White Dragon plus both tiles of one pair. You can protect five pairs.`);
  }
  if (id === 'joker' && answers.length === 0) {
    const option = getLegalJokerExchangeOptions(frame.game, 'human').find(option => option.rackTile.id === selected[0]);
    return option ? pass('A natural tile for a little flexibility.', `${tileLabel(option.rackTile)} matches Mara’s exposure. The rules allow you to replace its Joker on your turn, then use that Joker in your own hand.`)
      : fail('Match the natural tiles in Mara’s exposed pung. A different tile cannot replace that Joker.');
  }
  if (id === 'defense') {
    const scores = frame.allowedTileIds!.map(tileId => ({ tileId, lines: defenseLines(frame.game, tileId) }));
    const picked = scores.find(choice => choice.tileId === selected[0])!;
    return picked.lines.length === Math.min(...scores.map(choice => choice.lines.length))
      ? pass('You used the exposed sets.', 'Mara’s two Crak pungs fit Crak Ladder, which still needs its White Dragon pair. A Green Dragon fits none of those remaining requirements. That is a clue, not guaranteed safety.')
      : fail('The exposed 1 Crak and 2 Crak pungs point to Crak Ladder. Its White Dragon pair is still a possibility. Compare the other Dragon before discarding.');
  }
  const before = missionFit(frame.game, frame.target!).matchingTileIds.length;
  const moved = checkedAction(frame.game, 'human', { type: 'DISCARD_TILE', tileId: selected[0] });
  const after = missionFit(moved, frame.target!).matchingTileIds.length;
  return after === before ? pass('You protected the plan.', `Your discard keeps all ${after} tiles that fit ${frame.target!.name}. ${id === 'pairs' ? 'Natural pairs stay together; a Joker cannot replace one.' : id === 'joker' ? 'The redeemed Joker can support a group of three or more.' : 'Choosing a target makes your spare tiles easier to see.'}`)
    : fail(`That discard reduces the fit from ${before} to ${after}. Look for a tile outside the target so you keep the useful groups.`);
}
