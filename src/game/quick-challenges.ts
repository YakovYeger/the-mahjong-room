import { createPreparedPuzzle } from './prepared-challenge';
import { TrainingCardProvider } from './training-card';

export const quickChallengeLessons = [
  { handId: 'evening-dots', seed: 90101, title: 'Find the odd tile out', hint: 'Keep the Dots and East pair. Which tile belongs to neither?', lesson: 'A clear target helps you see which tile you can spare.' },
  { handId: 'garden-path', seed: 90102, title: 'Protect your pairs', hint: 'This concealed hand uses natural pairs. Keep the Bams and Flowers together.', lesson: 'Singles and pairs must be natural. Jokers cannot replace them.' },
  { handId: 'crak-ladder', seed: 90103, title: 'Keep your groups together', hint: 'Protect the Crak groups and White Dragon pair.', lesson: 'Keep useful groups together while you work toward your target.' },
] as const;

export function quickChallenge(index: number) {
  const lesson = quickChallengeLessons[index];
  if (!lesson) throw new Error('Unknown quick challenge.');
  const hand = TrainingCardProvider.getHands().find(hand => hand.id === lesson.handId)!;
  return { ...createPreparedPuzzle({ cardId: 'training-card' as const, seed: lesson.seed, hand, variants: [hand] }, `quick-v1-${index}`), ...lesson };
}

export const QUICK_PROGRESS_KEY = 'mahjong-room:quick-challenges:v1';
export interface QuickProgress { version: 1; step: number; completed: number; solved: boolean }
export const initialQuickProgress: QuickProgress = { version: 1, step: 0, completed: 0, solved: false };
export function parseQuickProgress(raw: string | null): QuickProgress {
  try {
    const value = JSON.parse(raw ?? 'null');
    if (value?.version === 1 && Number.isInteger(value.step) && value.step >= 0 && value.step < 3
      && Number.isInteger(value.completed) && value.completed >= 0 && value.completed <= 3 && typeof value.solved === 'boolean'
      && value.completed >= value.step + Number(value.solved)) return value;
  } catch { /* Storage is optional. */ }
  return { ...initialQuickProgress };
}
