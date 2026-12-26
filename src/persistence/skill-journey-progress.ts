import { gradeMission, journeyMissionIds, type JourneyMissionId, type MissionAnswers } from '../game/skill-journey';

export const JOURNEY_PROGRESS_KEY = 'mahjong-room:skill-journey:v1';
export interface JourneyProgress {
  version: 1;
  activeMission: JourneyMissionId;
  completed: JourneyMissionId[];
  runs: Partial<Record<JourneyMissionId, MissionAnswers>>;
}
export function initialJourneyProgress(): JourneyProgress {
  return { version: 1, activeMission: 'direction', completed: [], runs: {} };
}

/** Reconstruct only legal, successful decisions; no game state or account data is stored. */
export function parseJourneyProgress(raw: string | null): JourneyProgress {
  const initial = initialJourneyProgress();
  try {
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return initial;
    const value = saved as Record<string, unknown>;
    if (value.version !== 1) return initial;
    const activeMission = journeyMissionIds.find(id => id === value.activeMission) ?? initial.activeMission;
    const completed = journeyMissionIds.filter(id => Array.isArray(value.completed) && value.completed.includes(id));
    const runs: JourneyProgress['runs'] = {};
    const storedRuns = value.runs && typeof value.runs === 'object' && !Array.isArray(value.runs) ? value.runs as Record<string, unknown> : {};
    for (const id of journeyMissionIds) {
      const answers = storedRuns[id];
      if (!Array.isArray(answers) || answers.length > 2) continue;
      const valid: MissionAnswers = [];
      for (const selection of answers) {
        if (!Array.isArray(selection) || selection.length < 1 || selection.length > 3 || !selection.every(item => typeof item === 'string' && item.length <= 160)) break;
        if (!gradeMission(id, valid, selection).correct) break;
        valid.push([...selection]);
      }
      runs[id] = valid;
      if (valid.length === 2 && !completed.includes(id)) completed.push(id);
    }
    return { version: 1, activeMission, completed: journeyMissionIds.filter(id => completed.includes(id)), runs };
  } catch { return initial; }
}

export function recordJourneyAnswer(progress: JourneyProgress, id: JourneyMissionId, selection: string[]): JourneyProgress {
  const answers = progress.runs[id] ?? [];
  if (!gradeMission(id, answers, selection).correct) return progress;
  const next = [...answers, [...selection]];
  return { ...progress, activeMission: id, completed: journeyMissionIds.filter(mission => progress.completed.includes(mission) || mission === id && next.length === 2), runs: { ...progress.runs, [id]: next } };
}

export function replayJourneyMission(progress: JourneyProgress, id: JourneyMissionId): JourneyProgress {
  return { ...progress, activeMission: id, runs: { ...progress.runs, [id]: [] } };
}
