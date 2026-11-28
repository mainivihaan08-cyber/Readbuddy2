import { getActiveChildId } from './storage';

export type MouthGuideLastResult = 'correct' | 'try-again';

export interface MouthGuideSoundStats {
  soundId: string;
  practiceCount: number;
  lastResult: MouthGuideLastResult;
  lastWord?: string;
  updatedAt: number;
}

export type MouthGuideProgressMap = Record<string, MouthGuideSoundStats>;

const MOUTH_GUIDE_STORAGE_PREFIX = 'mouthGuide_progress_v1_';

function getStorageKey(childId?: string): string {
  // Read existing childId only — never modify childId or existing keys
  const resolvedId = childId || getActiveChildId();
  return `${MOUTH_GUIDE_STORAGE_PREFIX}${resolvedId}`;
}

export function getMouthGuideProgress(childId?: string): MouthGuideProgressMap {
  try {
    const key = getStorageKey(childId);
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMouthGuideAttempt(
  soundId: string,
  result: MouthGuideLastResult,
  wordPracticed?: string,
  childId?: string
): MouthGuideProgressMap {
  try {
    const key = getStorageKey(childId);
    const current = getMouthGuideProgress(childId);
    const prev = current[soundId];
    const updated: MouthGuideProgressMap = {
      ...current,
      [soundId]: {
        soundId,
        practiceCount: (prev?.practiceCount || 0) + 1,
        lastResult: result,
        lastWord: wordPracticed || prev?.lastWord,
        updatedAt: Date.now(),
      },
    };
    localStorage.setItem(key, JSON.stringify(updated));
    return updated;
  } catch {
    return getMouthGuideProgress(childId);
  }
}
