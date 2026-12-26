import { describe, expect, it } from 'vitest';
import { defenseLines, gradeMission, journeyMissions, missionFit, missionFrame, type JourneyMissionId, type MissionAnswers } from '../src/game/skill-journey';
import { cardTileKey } from '../src/game/training-card';
import { createWall } from '../src/game/tiles';
import { initialJourneyProgress, parseJourneyProgress, recordJourneyAnswer, replayJourneyMission } from '../src/persistence/skill-journey-progress';

function ids(id: JourneyMissionId, answers: MissionAnswers, keys: string[]) {
  const pool = [...missionFrame(id, answers).game.players[0].rack];
  return keys.map(key => {
    const index = pool.findIndex(tile => cardTileKey(tile) === key);
    if (index < 0) throw Error(`Missing ${key}`);
    return pool.splice(index, 1)[0].id;
  });
}
function solutions(id: JourneyMissionId): MissionAnswers {
  if (id === 'direction') return [['evening-dots'], ids(id, [['evening-dots']], ['wind-north'])];
  if (id === 'pairs') {
    const pass = ids(id, [], ['bamboo-1', 'bamboo-1', 'dragon-white']);
    return [pass, ids(id, [pass], ['joker'])];
  }
  if (id === 'switch') return [['evening-dots'], ['twin-runs']];
  if (id === 'joker') {
    const exchange = ids(id, [], ['characters-1']);
    return [exchange, ids(id, [exchange], ['dragon-white'])];
  }
  return [ids(id, [], ['dragon-green']), ['ruled-out']];
}

describe('five original skill missions', () => {
  it('provides two solvable decisions and a complete physical deck at every step', () => {
    const deck = createWall().map(tile => tile.id).sort();
    for (const mission of journeyMissions) {
      const answers = solutions(mission.id);
      for (let step = 0; step < 2; step++) {
        const prefix = answers.slice(0, step);
        const frame = missionFrame(mission.id, prefix);
        expect(frame.game.cardId).toBe('training-card');
        const physical = [...frame.game.wall, ...frame.game.discards, ...frame.game.players.flatMap(player => [...player.rack, ...player.exposures.flatMap(set => set.tiles)])];
        expect(physical.map(tile => tile.id).sort(), `${mission.id}/${step}`).toEqual(deck);
        expect(frame.game.players[0].rack).toHaveLength(14);
        expect(gradeMission(mission.id, prefix, answers[step]).correct, `${mission.id}/${step}`).toBe(true);
        expect(missionFrame(mission.id, prefix)).toEqual(frame);
      }
    }
  });

  it('accepts either viable opening plan, then grades the discard against that exact plan', () => {
    for (const plan of ['evening-dots', 'twin-runs']) {
      expect(gradeMission('direction', [], [plan]).correct).toBe(true);
      const frame = missionFrame('direction', [[plan]]);
      const layout = missionFit(frame.game, frame.target!);
      const good = layout.extras[0];
      expect(gradeMission('direction', [[plan]], [good.id]).correct).toBe(true);
      const indispensable = frame.game.players[0].rack.find(tile => layout.matchingTileIds.includes(tile.id) && cardTileKey(tile) === 'dots-4')!;
      expect(gradeMission('direction', [[plan]], [indispensable.id]).correct).toBe(false);
    }
  });

  it('distinguishes protecting whole pairs from splitting two, and never permits passing Jokers', () => {
    const wholePair = ids('pairs', [], ['bamboo-1', 'bamboo-1', 'dragon-white']);
    const splitPairs = ids('pairs', [], ['bamboo-1', 'bamboo-2', 'dragon-white']);
    expect(gradeMission('pairs', [], wholePair).correct).toBe(true);
    expect(gradeMission('pairs', [], splitPairs).correct).toBe(false);
    expect(gradeMission('pairs', [], ids('pairs', [], ['bamboo-1', 'bamboo-1', 'joker'])).correct).toBe(false);
    const receipt = missionFrame('pairs', [wholePair]);
    expect(receipt.receipt!.received!.map(cardTileKey)).toEqual(['bamboo-6', 'bamboo-6', 'flower-any']);
    expect(receipt.game.events.some(event => event.type === 'CHARLESTON_PASS_COMPLETED')).toBe(true);
  });

  it('changes the closer plan after the prepared receipt rather than declaring one hand universally best', () => {
    const opening = missionFrame('switch');
    expect(opening.choices.map(choice => missionFit(opening.game, choice.hand!).matchingTileIds.length)).toEqual([11, 8]);
    const later = missionFrame('switch', [['evening-dots']]);
    expect(later.choices.map(choice => missionFit(later.game, choice.hand!).matchingTileIds.length)).toEqual([8, 11]);
    expect(gradeMission('switch', [['evening-dots']], ['evening-dots']).correct).toBe(false);
    expect(gradeMission('switch', [['evening-dots']], ['twin-runs']).correct).toBe(true);
  });

  it('performs the legal Joker exchange and then asks for a useful discard', () => {
    const exchange = ids('joker', [], ['characters-1']);
    expect(gradeMission('joker', [], ids('joker', [], ['dragon-white'])).correct).toBe(false);
    const result = missionFrame('joker', [exchange]);
    expect(result.game.players[1].exposures[0].tiles.every(tile => cardTileKey(tile) === 'characters-1')).toBe(true);
    expect(result.game.players[0].rack.some(tile => tile.type.kind === 'joker')).toBe(true);
    expect(result.game.events.at(-1)?.type).toBe('JOKER_EXCHANGED');
    expect(missionFit(result.game, result.target!).matchingTileIds).toHaveLength(13);
    expect(gradeMission('joker', [exchange], ids('joker', [exchange], ['joker'])).correct).toBe(false);
  });

  it('uses only public clues and the viewer rack to identify remaining lines', () => {
    const opening = missionFrame('defense');
    const white = ids('defense', [], ['dragon-white'])[0];
    const green = ids('defense', [], ['dragon-green'])[0];
    expect(defenseLines(opening.game, white).map(hand => hand.id)).toEqual(['crak-ladder']);
    expect(defenseLines(opening.game, green)).toEqual([]);
    const changedHidden = structuredClone(opening.game);
    changedHidden.players.slice(1).forEach(player => { player.rack = []; });
    changedHidden.wall = [];
    expect(defenseLines(changedHidden, white)).toEqual(defenseLines(opening.game, white));
    const later = missionFrame('defense', [[green]]);
    expect(later.game.discards.filter(tile => cardTileKey(tile) === 'dragon-white')).toHaveLength(3);
    expect(later.game.discards.some(tile => tile.id === green)).toBe(true);
    expect(later.game.players[0].rack.some(tile => tile.id === green)).toBe(false);
    expect(defenseLines(later.game, white)).toEqual([]);
    expect(gradeMission('defense', [[green]], ['still-live']).correct).toBe(false);
  });

  it('rejects missing, duplicate, unknown and extra decisions', () => {
    expect(gradeMission('direction', [], ['unknown']).correct).toBe(false);
    expect(gradeMission('joker', [], ['not-a-tile']).correct).toBe(false);
    const tile = ids('pairs', [], ['bamboo-1'])[0];
    expect(gradeMission('pairs', [], [tile, tile, tile]).correct).toBe(false);
    expect(gradeMission('direction', [], []).correct).toBe(false);
    expect(gradeMission('direction', solutions('direction'), ['evening-dots']).correct).toBe(false);
  });
});

describe('journey progress isolation and recovery', () => {
  it('saves both steps, restores progress, and preserves practiced skills when replaying', () => {
    let progress = initialJourneyProgress();
    for (const mission of journeyMissions) for (const answer of solutions(mission.id)) progress = recordJourneyAnswer(progress, mission.id, answer);
    expect(progress.completed).toHaveLength(5);
    expect(parseJourneyProgress(JSON.stringify(progress))).toEqual(progress);
    const replay = replayJourneyMission(progress, 'joker');
    expect(replay.runs.joker).toEqual([]);
    expect(replay.completed).toEqual(progress.completed);
    expect(progress.runs.joker).toHaveLength(2);
  });
  it('does not save incorrect answers and reconstructs only a valid prefix from malformed storage', () => {
    const progress = initialJourneyProgress();
    expect(recordJourneyAnswer(progress, 'direction', ['unknown'])).toBe(progress);
    for (const raw of ['{', 'null', '[]', '2', '{"version":99}']) expect(parseJourneyProgress(raw)).toEqual(progress);
    const restored = parseJourneyProgress(JSON.stringify({ version: 1, activeMission: 'switch', completed: ['direction', 'invalid', 'direction'], runs: { switch: [['evening-dots'], ['unknown']], direction: [['fake']], joker: 'invalid' } }));
    expect(restored.completed).toEqual(['direction']);
    expect(restored.runs.switch).toEqual([['evening-dots']]);
    expect(restored.runs.direction).toEqual([]);
    expect(restored.activeMission).toBe('switch');
  });
});
