/**
 * ReadBuddy - Professional READ Module Independent Progress Engine
 * Segregated data management for the 4-level structured reading curriculum:
 * - Level 1: Single Words Only
 * - Level 2: Word Combinations
 * - Level 3: Short Sentences
 * - Level 4: Paragraphs & Stories
 */

import { AppLanguage } from '../types';
import {
  wordSimilarity,
  detectSubstitution,
  normalizeForCompare,
  arePhoneticallyEquivalent,
  isSingleVowelDifferenceOnly,
} from './soundAnalysis';
import { addStars, isLenientBeginnerMode } from './storage';
import { isHomophoneOrAliasMatch } from '../data/homophones';
import { matchesIndianAccent, isIndianAccentToleranceEnabled } from '../data/indianAccentRules';
import { ReadWordItem } from '../data/readModuleData';
import { analyzeRepeatedWordArtifacts } from './smartVoiceIsolationEngine';
import {
  getLevelBankItems,
  getMasteredItemIdsForLevel,
  getPracticedItemIdsForLevel,
} from './wordRotationEngine';

export interface ReadAttemptResult {
  isRecognized: boolean; // Did the child attempt the word? (e.g. 'wabbit' for 'rabbit')
  clarityScore: number; // 0-100% pronunciation similarity
  isSuccess: boolean; // Meets passing threshold
  attemptNumber: number;
  expectedText: string;
  spokenText: string;
  feedbackTextEn: string;
  feedbackTextHi: string;
  educationalTipEn?: string;
  educationalTipHi?: string;
  needsMorePractice: boolean;
  isFirstShortWordMiss?: boolean;
  isAudioRetry?: boolean;
  audioQualityScore?: number;
  audioRetryReason?: string;
}

export interface ReadSessionHistoryItem {
  id: string;
  timestamp: number;
  dateFormatted: string;
  levelNumber: 1 | 2 | 3 | 4;
  levelName: string;
  itemsAttempted: number;
  itemsMastered: number;
  accuracyPercent: number;
  wordsToPracticeAgain: string[];
  audioRetryCount?: number;
}

export interface ReadLevelProgress {
  levelNumber: 1 | 2 | 3 | 4;
  isUnlocked: boolean;
  isManuallyUnlockedByParent: boolean;
  totalAvailable: number;
  practicedCount: number;
  masteredCount: number;
  needsPracticeList: string[]; // List of word/item IDs
  accuracyPercent: number;
  lastPracticedDate?: string;
  totalAttemptsCount?: number;
  successfulAttemptsCount?: number;
  practicedItemIds?: string[];
  masteredItemIds?: string[];
}

export interface ReadOverallDashboard {
  currentActiveLevel: 1 | 2 | 3 | 4;
  overallAccuracy: number;
  totalWordsPracticed: number;
  totalWordsMastered: number;
  totalWordsNeedingPractice: number;
  levels: Record<1 | 2 | 3 | 4, ReadLevelProgress>;
  recentSessions: ReadSessionHistoryItem[];
  adaptivePracticeQueue: ReadWordItem[];
}

// Storage keys
const READ_PROGRESS_STORAGE_KEY = 'readbuddy_reading_progress_v2';
const READ_HISTORY_STORAGE_KEY = 'readbuddy_reading_history_v2';

/**
 * Get the initial default state for Level 1-4 progress
 */
function getDefaultLevelProgress(): Record<1 | 2 | 3 | 4, ReadLevelProgress> {
  return {
    1: {
      levelNumber: 1,
      isUnlocked: true, // Always unlocked
      isManuallyUnlockedByParent: false,
      totalAvailable: getLevelBankItems(1).length,
      practicedCount: 0,
      masteredCount: 0,
      needsPracticeList: [],
      accuracyPercent: 0,
      totalAttemptsCount: 0,
      successfulAttemptsCount: 0,
      practicedItemIds: [],
      masteredItemIds: [],
    },
    2: {
      levelNumber: 2,
      isUnlocked: false,
      isManuallyUnlockedByParent: false,
      totalAvailable: getLevelBankItems(2).length,
      practicedCount: 0,
      masteredCount: 0,
      needsPracticeList: [],
      accuracyPercent: 0,
      totalAttemptsCount: 0,
      successfulAttemptsCount: 0,
      practicedItemIds: [],
      masteredItemIds: [],
    },
    3: {
      levelNumber: 3,
      isUnlocked: false,
      isManuallyUnlockedByParent: false,
      totalAvailable: getLevelBankItems(3).length,
      practicedCount: 0,
      masteredCount: 0,
      needsPracticeList: [],
      accuracyPercent: 0,
      totalAttemptsCount: 0,
      successfulAttemptsCount: 0,
      practicedItemIds: [],
      masteredItemIds: [],
    },
    4: {
      levelNumber: 4,
      isUnlocked: false,
      isManuallyUnlockedByParent: false,
      totalAvailable: getLevelBankItems(4).length,
      practicedCount: 0,
      masteredCount: 0,
      needsPracticeList: [],
      accuracyPercent: 0,
      totalAttemptsCount: 0,
      successfulAttemptsCount: 0,
      practicedItemIds: [],
      masteredItemIds: [],
    },
  };
}

/**
 * Load raw level progress records and automatically migrate legacy data
 * so masteredCount is strictly <= totalAvailable (fixes "Mastered: 286 / 43")
 */
export function getReadLevelProgress(): Record<1 | 2 | 3 | 4, ReadLevelProgress> {
  try {
    const raw = localStorage.getItem(READ_PROGRESS_STORAGE_KEY);
    const defaults = getDefaultLevelProgress();
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);

    const buildLevelState = (lvl: 1 | 2 | 3 | 4): ReadLevelProgress => {
      const def = defaults[lvl];
      const stored = parsed?.[lvl] || {};
      const totalAvailable = getLevelBankItems(lvl).length;

      // Migrate attempt counters cleanly if older schema did not track totalAttemptsCount
      const hasNewAttemptFields = typeof stored.totalAttemptsCount === 'number';
      const legacyPracticed = Math.max(0, Number(stored.practicedCount) || 0);
      const legacyMastered = Math.max(0, Number(stored.masteredCount) || 0);

      const totalAttemptsCount = hasNewAttemptFields
        ? Math.max(0, Number(stored.totalAttemptsCount) || 0)
        : Math.max(legacyPracticed, legacyMastered);

      const successfulAttemptsCount = hasNewAttemptFields
        ? Math.min(totalAttemptsCount, Math.max(0, Number(stored.successfulAttemptsCount) || 0))
        : Math.min(totalAttemptsCount, legacyMastered);

      // Unique mastered items (3 correct in a row) & practiced items from rotation engine
      const rotationMasteredIds = getMasteredItemIdsForLevel(lvl);
      const rotationPracticedIds = getPracticedItemIdsForLevel(lvl);

      const storedPracticedIds: string[] = Array.isArray(stored.practicedItemIds)
        ? stored.practicedItemIds
        : [];
      const uniquePracticedIds = Array.from(new Set([...rotationPracticedIds, ...storedPracticedIds]));

      const masteredCount = Math.min(totalAvailable, rotationMasteredIds.length);
      const practicedCount = Math.min(totalAvailable, Math.max(uniquePracticedIds.length, masteredCount));

      const accuracyPercent =
        totalAttemptsCount > 0
          ? Math.min(100, Math.round((successfulAttemptsCount / totalAttemptsCount) * 100))
          : 0;

      const needsPracticeList: string[] = Array.isArray(stored.needsPracticeList)
        ? Array.from(new Set(stored.needsPracticeList))
        : [];

      return {
        ...def,
        ...stored,
        levelNumber: lvl,
        totalAvailable,
        practicedCount,
        masteredCount,
        needsPracticeList,
        accuracyPercent,
        totalAttemptsCount,
        successfulAttemptsCount,
        practicedItemIds: uniquePracticedIds,
        masteredItemIds: rotationMasteredIds,
      };
    };

    const l1 = buildLevelState(1);
    l1.isUnlocked = true;

    const l2 = buildLevelState(2);
    l2.isUnlocked =
      Boolean(parsed?.[2]?.isUnlocked) ||
      Boolean(l2.isManuallyUnlockedByParent) ||
      (l1.accuracyPercent >= 60 &&
        (l1.masteredCount >= 5 || (l1.successfulAttemptsCount || 0) >= 5));

    const l3 = buildLevelState(3);
    l3.isUnlocked =
      Boolean(parsed?.[3]?.isUnlocked) ||
      Boolean(l3.isManuallyUnlockedByParent) ||
      (l2.accuracyPercent >= 60 &&
        (l2.masteredCount >= 4 || (l2.successfulAttemptsCount || 0) >= 4));

    const l4 = buildLevelState(4);
    l4.isUnlocked =
      Boolean(parsed?.[4]?.isUnlocked) ||
      Boolean(l4.isManuallyUnlockedByParent) ||
      (l3.accuracyPercent >= 60 &&
        (l3.masteredCount >= 3 || (l3.successfulAttemptsCount || 0) >= 3));

    const result: Record<1 | 2 | 3 | 4, ReadLevelProgress> = { 1: l1, 2: l2, 3: l3, 4: l4 };

    // Persist migrated shape silently once if legacy fields were upgraded
    if (
      parsed?.[1] &&
      (typeof parsed[1].totalAttemptsCount !== 'number' ||
        (Number(parsed[1].masteredCount) || 0) > l1.totalAvailable)
    ) {
      try {
        localStorage.setItem(READ_PROGRESS_STORAGE_KEY, JSON.stringify(result));
      } catch {
        // ignore storage write failures
      }
    }

    return result;
  } catch (e) {
    return getDefaultLevelProgress();
  }
}

/**
 * Save level progress
 */
function saveReadLevelProgress(data: Record<1 | 2 | 3 | 4, ReadLevelProgress>): void {
  try {
    localStorage.setItem(READ_PROGRESS_STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new Event('readbuddy_reading_progress_updated'));
  } catch (e) {
    console.warn('Could not save read progress', e);
  }
}

/**
 * Parent manual unlock / lock override for any level
 */
export function toggleParentLevelUnlock(levelNumber: 1 | 2 | 3 | 4, unlock: boolean): void {
  const current = getReadLevelProgress();
  current[levelNumber].isManuallyUnlockedByParent = unlock;
  if (unlock) {
    current[levelNumber].isUnlocked = true;
  }
  saveReadLevelProgress(current);
}

/**
 * Get reading history log
 */
export function getReadSessionHistory(): ReadSessionHistoryItem[] {
  try {
    const raw = localStorage.getItem(READ_HISTORY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

/**
 * Record a completed reading session
 */
export function recordReadSessionHistory(session: Omit<ReadSessionHistoryItem, 'id' | 'timestamp' | 'dateFormatted'>): void {
  try {
    const list = getReadSessionHistory();
    const newItem: ReadSessionHistoryItem = {
      ...session,
      id: `read_sess_${Date.now()}`,
      timestamp: Date.now(),
      dateFormatted: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    };

    const updated = [newItem, ...list].slice(0, 50); // Keep last 50
    localStorage.setItem(READ_HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.warn('Could not save read history', e);
  }
}

/**
 * Analyze speech recording specifically for READ module:
 * Distinguishes Reading Recognition (Did child attempt the word?) from Pronunciation/Speech Clarity.
 * Applies supportive child-friendly feedback rules.
 */
export function analyzeReadingAttempt(
  expectedText: string,
  spokenTranscript: string,
  attemptNumber: number,
  language: AppLanguage = 'en',
  alternatives: string[] = []
): ReadAttemptResult {
  const isLenient = isLenientBeginnerMode();
  const cleanExp = normalizeForCompare(expectedText, language).toLowerCase();
  const isShortWord = cleanExp.length > 0 && cleanExp.length <= 3;

  // Build candidate list: when lenient mode is ON, check ALL up to 5 alternatives; when OFF, keep strict single-transcript behavior
  const rawCandidates = isLenient
    ? [spokenTranscript, ...(Array.isArray(alternatives) ? alternatives : [])]
    : [spokenTranscript];

  const uniqueCandidates: string[] = [];
  const seenCand = new Set<string>();
  for (const rawCand of rawCandidates) {
    const trimmed = (rawCand || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seenCand.has(key)) continue;
    seenCand.add(key);
    uniqueCandidates.push(trimmed);
  }
  if (uniqueCandidates.length === 0) {
    uniqueCandidates.push('');
  }

  let bestSpokenDisplay = spokenTranscript || '';
  let bestSimilarity = 0;
  let bestClarityScore = 0;
  let bestIsExact = false;
  let bestIsPhoneticSub = false;
  let bestIsRecognized = false;
  let bestIsSuccess = false;

  for (const cand of uniqueCandidates) {
    const repeatAnalysis = analyzeRepeatedWordArtifacts(expectedText, cand);
    const effectiveSpoken = repeatAnalysis.cleanedTranscript;
    const cleanSpk = normalizeForCompare(effectiveSpoken, language).toLowerCase();

    const similarity = wordSimilarity(cleanExp, cleanSpk);
    const isExact = cleanExp.length > 0 && cleanSpk.length > 0 && cleanExp === cleanSpk;

    // Homophone / alias match counts as exact match when lenient mode is ON
    const isAlias =
      isLenient &&
      cleanExp.length > 0 &&
      cleanSpk.length > 0 &&
      (isHomophoneOrAliasMatch(expectedText, effectiveSpoken) ||
        isHomophoneOrAliasMatch(cleanExp, cleanSpk));

    // Indian English accent tolerance match
    const isIndianAccent =
      cleanExp.length > 0 &&
      cleanSpk.length > 0 &&
      matchesIndianAccent(cleanExp, cleanSpk);

    // Detect genuine child articulation substitutions (e.g. 'r' -> 'w' in rabbit -> wabbit)
    const sub = detectSubstitution(cleanExp, cleanSpk, language);
    const isPhoneticSubstitution = !!(sub && similarity >= 0.75);

    // Lenient short-word checks (Soundex/Metaphone OR single-vowel difference for Hindi-medium/beginner level)
    const isPhoneticMatch =
      isLenient && isShortWord && cleanSpk.length > 0 && arePhoneticallyEquivalent(cleanExp, cleanSpk);
    const isVowelOnlyDiff =
      isLenient &&
      isShortWord &&
      (language === 'hi' || isLenient) &&
      isSingleVowelDifferenceOnly(cleanExp, cleanSpk);

    const isRecognized =
      isExact ||
      isAlias ||
      isIndianAccent ||
      isPhoneticMatch ||
      isVowelOnlyDiff ||
      isPhoneticSubstitution ||
      similarity >= 0.70 ||
      (cleanExp.length >= 4 &&
        cleanSpk.length >= 4 &&
        (cleanExp.includes(cleanSpk) || cleanSpk.includes(cleanExp)) &&
        similarity >= 0.65);

    const clarityScore =
      isExact || isAlias || isIndianAccent
        ? 100
        : isPhoneticMatch || isVowelOnlyDiff
        ? Math.max(85, Math.round(similarity * 100))
        : Math.round(similarity * 100);

    let isSuccess = false;
    if (isExact || isAlias || isIndianAccent) {
      isSuccess = true;
    } else if (cleanExp.length <= 3) {
      if (isLenient) {
        isSuccess =
          isPhoneticMatch ||
          isVowelOnlyDiff ||
          (isPhoneticSubstitution && similarity >= 0.80);
      } else {
        // Strict legacy behavior when lenient mode is OFF
        isSuccess = isPhoneticSubstitution && similarity >= 0.80;
      }
    } else {
      // Longer words (>= 4 chars): keep existing clarity score logic unchanged
      isSuccess = clarityScore >= 80 || (isPhoneticSubstitution && similarity >= 0.75);
    }

    // Track best candidate; return immediately on first winning match across all 5 alternatives
    if (isSuccess) {
      bestSpokenDisplay = cand;
      bestSimilarity = Math.max(bestSimilarity, similarity);
      bestClarityScore = clarityScore;
      bestIsExact = isExact || isAlias || isIndianAccent;
      bestIsPhoneticSub = isPhoneticSubstitution;
      bestIsRecognized = true;
      bestIsSuccess = true;
      break;
    }

    if (similarity >= bestSimilarity || bestSpokenDisplay === '') {
      bestSpokenDisplay = cand;
      bestSimilarity = similarity;
      bestClarityScore = clarityScore;
      bestIsExact = isExact;
      bestIsPhoneticSub = isPhoneticSubstitution;
      bestIsRecognized = isRecognized;
    }
  }

  let feedbackTextEn = '';
  let feedbackTextHi = '';
  let educationalTipEn: string | undefined;
  let educationalTipHi: string | undefined;
  let isFirstShortWordMiss = false;

  if (bestIsSuccess) {
    const positivePhrases = [
      '✓ Great reading!',
      '✓ Nice work!',
      '✓ Excellent reading!',
      '✓ You got it! Well done!'
    ];
    const positivePhrasesHi = [
      '✓ बहुत बढ़िया पठन!',
      '✓ शानदार प्रयास!',
      '✓ बहुत अच्छा उच्चारण!',
      '✓ बिल्कुल सही! शाबाश!'
    ];
    const pick = Math.floor(Math.random() * positivePhrases.length);
    feedbackTextEn = positivePhrases[pick];
    feedbackTextHi = positivePhrasesHi[pick];
  } else if (isLenient && isShortWord && attemptNumber === 1) {
    // 2 attempts for short words before marking wrong: gentle prompt on first miss
    isFirstShortWordMiss = true;
    feedbackTextEn = 'Ek baar aur try karo! 😊';
    feedbackTextHi = 'एक बार और ट्राई करो! 😊';
    educationalTipEn = 'Good start! Tap Read Aloud and say the word clearly once more.';
    educationalTipHi = 'अच्छा प्रयास! बटन दबाकर शब्द को एक बार फिर से साफ बोलें।';
  } else if (bestIsRecognized) {
    // Child attempted word but pronunciation differs
    feedbackTextEn = attemptNumber < 3
      ? "Good try! Let's say it once more clearly."
      : "You are getting better! Great effort.";
    feedbackTextHi = attemptNumber < 3
      ? "अच्छा प्रयास! एक बार और स्पष्ट आवाज़ में बोलें।"
      : "आप निरंतर सीख रहे हैं! बहुत अच्छा प्रयास।";

    educationalTipEn = "Word recognized! Additional pronunciation practice will build clarity.";
    educationalTipHi = "शब्द की पहचान सही है! थोड़े और अभ्यास से आवाज़ और स्पष्ट होगी।";
  } else {
    // Speech was unclear or empty
    feedbackTextEn = attemptNumber < 3
      ? "Let's try this word again. Listen and repeat!"
      : "3 attempts completed! Great effort!";
    feedbackTextHi = attemptNumber < 3
      ? "आइए इसे दोबारा आज़माएं। सुनकर दोहराएं!"
      : "३ प्रयास पूरे हुए! बहुत अच्छा प्रयास!";

    educationalTipEn = "Listen to the audio first, then speak clearly into the microphone.";
    educationalTipHi = "पहले ऑडियो सुनें, फिर माइक में स्पष्ट रूप से बोलें।";
  }

  return {
    isRecognized: bestIsRecognized,
    clarityScore: bestIsExact ? 100 : bestClarityScore,
    isSuccess: bestIsSuccess,
    attemptNumber,
    expectedText,
    spokenText: bestSpokenDisplay || '(Unclear / Silence)',
    feedbackTextEn,
    feedbackTextHi,
    educationalTipEn,
    educationalTipHi,
    needsMorePractice: !bestIsSuccess && !isFirstShortWordMiss,
    isFirstShortWordMiss,
  };
}

/**
 * Record single item result in level progress and adaptive practice bucket.
 * Syncs masteredCount with unique 3-in-a-row mastered items (strictly <= totalAvailable).
 */
export function recordItemResult(
  levelNumber: 1 | 2 | 3 | 4,
  itemId: string,
  isSuccess: boolean
): void {
  const current = getReadLevelProgress();
  const lvl = current[levelNumber];
  const totalAvailable = getLevelBankItems(levelNumber).length;

  lvl.totalAvailable = totalAvailable;
  lvl.lastPracticedDate = new Date().toISOString().slice(0, 10);

  // Track real attempt counters for accurate accuracy %
  lvl.totalAttemptsCount = (lvl.totalAttemptsCount || 0) + 1;
  if (isSuccess) {
    lvl.successfulAttemptsCount = (lvl.successfulAttemptsCount || 0) + 1;
    // Remove from needs practice if succeeded
    lvl.needsPracticeList = lvl.needsPracticeList.filter((id) => id !== itemId);
    // Award 2 stars for successful reading
    addStars(2);
  } else {
    // Add to adaptive needs practice list (no duplicates)
    if (!lvl.needsPracticeList.includes(itemId)) {
      lvl.needsPracticeList.push(itemId);
    }
  }

  // Unique practiced & 3-in-a-row mastered items (capped at totalAvailable)
  const rotationPracticedIds = getPracticedItemIdsForLevel(levelNumber);
  const rotationMasteredIds = getMasteredItemIdsForLevel(levelNumber);
  const existingPracticed = Array.isArray(lvl.practicedItemIds) ? lvl.practicedItemIds : [];
  const mergedPracticedIds = Array.from(
    new Set([...existingPracticed, ...rotationPracticedIds, itemId])
  );

  lvl.practicedItemIds = mergedPracticedIds;
  lvl.masteredItemIds = rotationMasteredIds;
  lvl.masteredCount = Math.min(totalAvailable, rotationMasteredIds.length);
  lvl.practicedCount = Math.min(
    totalAvailable,
    Math.max(mergedPracticedIds.length, lvl.masteredCount)
  );

  // Calculate true level accuracy from real attempt counters
  lvl.accuracyPercent =
    lvl.totalAttemptsCount > 0
      ? Math.min(
          100,
          Math.round(((lvl.successfulAttemptsCount || 0) / lvl.totalAttemptsCount) * 100)
        )
      : 0;

  // Auto-unlock next level if accuracy & mastery/success threshold reached
  const unlockReq = levelNumber === 1 ? 5 : levelNumber === 2 ? 4 : 3;
  if (
    lvl.accuracyPercent >= 60 &&
    (lvl.masteredCount >= unlockReq || (lvl.successfulAttemptsCount || 0) >= unlockReq)
  ) {
    const nextLvl = (levelNumber + 1) as 1 | 2 | 3 | 4;
    if (current[nextLvl]) {
      current[nextLvl].isUnlocked = true;
    }
  }

  saveReadLevelProgress(current);
}

/**
 * Get comprehensive Read Overall Dashboard
 */
export function getReadOverallDashboard(): ReadOverallDashboard {
  const levels = getReadLevelProgress();
  const history = getReadSessionHistory();

  let totalPracticed = 0;
  let totalMastered = 0;
  let totalNeedsPractice = 0;
  let totalAttempts = 0;
  let totalSuccessfulAttempts = 0;

  Object.values(levels).forEach((l) => {
    totalPracticed += l.practicedCount;
    totalMastered += l.masteredCount;
    totalNeedsPractice += l.needsPracticeList.length;
    totalAttempts += l.totalAttemptsCount ?? l.practicedCount;
    totalSuccessfulAttempts += l.successfulAttemptsCount ?? l.masteredCount;
  });

  const overallAccuracy =
    totalAttempts > 0
      ? Math.min(100, Math.round((totalSuccessfulAttempts / totalAttempts) * 100))
      : 0;

  // Build adaptive practice queue from struggling Level 1 words (including Gemini-refilled words)
  const strugglingIds = levels[1].needsPracticeList;
  const level1Pool = getLevelBankItems(1) as ReadWordItem[];
  const adaptivePracticeQueue = level1Pool.filter((w) => strugglingIds.includes(w.id));

  return {
    currentActiveLevel: levels[4].isUnlocked
      ? 4
      : levels[3].isUnlocked
      ? 3
      : levels[2].isUnlocked
      ? 2
      : 1,
    overallAccuracy,
    totalWordsPracticed: totalPracticed,
    totalWordsMastered: totalMastered,
    totalWordsNeedingPractice: totalNeedsPractice,
    levels,
    recentSessions: history.slice(0, 10),
    adaptivePracticeQueue,
  };
}
