/**
 * ReadBuddy - Smart Word Rotation, Spaced Repetition & Auto-Refill Engine
 *
 * Implements:
 * 1. Per-item tracking: timesShown, timesCorrect, consecutiveCorrect, lastShownAt, masteredAt, nextReviewAt
 * 2. Recently shown ring buffer (last 30 items) - prevents showing those items again until list moves on
 * 3. Mastered = 3 correct in a row; returns only for spaced repetition after 1d, 3d, 7d, 14d
 * 4. Wrong items get higher priority, never back-to-back (enforces >= 5-6 other items in between)
 * 5. Session mix: ~70% new/weak, ~20% revision due, ~10% easy confidence-boosters
 * 6. Cross-session rule: child never sees the same word in 2 consecutive sessions unless it's a wrong/weak word due for review
 * 7. Silent Gemini auto-refill when < 20 unseen items remain in a level (offline-safe, never shows errors to child)
 * 8. Backward-compatible automatic migration from legacy readbuddy_child_word_performance_v3 & readbuddy_reading_progress_v2
 */

import {
  WORD_BANK_LEVEL_1,
  WORD_BANK_LEVEL_2,
  WORD_BANK_LEVEL_3,
} from '../data/wordBank';
import {
  LEVEL_4_STORIES,
  ReadWordItem,
  ReadCombinationItem,
  ReadSentenceItem,
  ReadStoryItem,
} from '../data/readModuleData';
import { getActiveChildId } from './storage';

export type ReadLevelItem =
  | ReadWordItem
  | ReadCombinationItem
  | ReadSentenceItem
  | ReadStoryItem;

export interface WordRotationRecord {
  itemId: string;
  levelNumber: 1 | 2 | 3 | 4;
  textNormalized: string;
  timesShown: number;
  timesCorrect: number;
  consecutiveCorrect: number;
  lastShownAt: number | null;
  masteredAt: number | null;
  nextReviewAt: number | null;
  reviewStage: number; // 0 => next is 1d, 1 => 3d, 2 => 7d, 3 => 14d
  lastWasWrong: boolean;
  shownOrderIndex: number;
}

export interface ChildWordRotationState {
  version: number;
  migratedLegacy: boolean;
  records: Record<string, WordRotationRecord>; // keyed by itemId
  recentlyShownIds: string[]; // last 30 itemIds (most recent at end)
  lastSessionItemIdsByLevel: Record<number, string[]>;
  totalShowCounter: number;
}

export interface StoredRefillWordItem extends ReadWordItem {
  addedAt: number;
}
export interface StoredRefillComboItem extends ReadCombinationItem {
  addedAt: number;
}
export interface StoredRefillSentenceItem extends ReadSentenceItem {
  addedAt: number;
}

export interface RefilledBankStore {
  1: StoredRefillWordItem[];
  2: StoredRefillComboItem[];
  3: StoredRefillSentenceItem[];
}

export interface ParentWordBankStats {
  totalWordsInBank: number;
  levelCounts: Record<1 | 2 | 3 | 4, number>;
  newWordsAddedThisWeek: number;
  wordsDueForRevisionToday: number;
  masteredTotal: number;
  unseenLevel1Count: number;
}

const ROTATION_STORAGE_KEY = 'readbuddy_word_rotation_v1';
const REFILLED_BANK_KEY = 'readbuddy_refilled_word_bank_v1';
const LEGACY_PERF_KEY = 'readbuddy_child_word_performance_v3';
const LEGACY_PROGRESS_KEY = 'readbuddy_reading_progress_v2';

const DAY_MS = 24 * 60 * 60 * 1000;
const SPACED_INTERVAL_DAYS = [1, 3, 7, 14];
const RECENTLY_SHOWN_LIMIT = 30;
const MIN_WRONG_GAP = 6; // Put 5-6 other items in between

// Cooldown & deduplication for background Gemini refill requests
const refillInFlight: Record<number, Promise<number> | null> = {};
const refillLastAttemptAt: Record<number, number> = {};
const REFILL_COOLDOWN_MS = 5 * 60 * 1000;

export function normalizeItemText(text: string): string {
  return (text || '')
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function getItemDisplayText(item: any): string {
  if (!item) return '';
  return item.word || item.phrase || item.sentence || item.text || item.title || '';
}

function getStageMeta(stage: 1 | 2 | 3 | 4): { en: string; hi: string } {
  switch (stage) {
    case 1:
      return { en: 'Stage 1: Very Easy', hi: 'चरण १: सरल शब्द' };
    case 2:
      return { en: 'Stage 2: CVC Words', hi: 'चरण २: CVC शब्द' };
    case 3:
      return { en: 'Stage 3: Digraphs & Blends', hi: 'चरण ३: संयुक्त ध्वनियाँ' };
    default:
      return { en: 'Stage 4: Multi-Syllable Words', hi: 'चरण ४: बहु-अक्षर शब्द' };
  }
}

// ============================================================================
// DYNAMIC WORD BANK (Static Bank + Gemini-Refilled Store, Deduplicated)
// ============================================================================

export function getRefilledBankStore(): RefilledBankStore {
  try {
    const raw = localStorage.getItem(REFILLED_BANK_KEY);
    if (!raw) return { 1: [], 2: [], 3: [] };
    const parsed = JSON.parse(raw);
    return {
      1: Array.isArray(parsed?.[1]) ? parsed[1] : [],
      2: Array.isArray(parsed?.[2]) ? parsed[2] : [],
      3: Array.isArray(parsed?.[3]) ? parsed[3] : [],
    };
  } catch {
    return { 1: [], 2: [], 3: [] };
  }
}

function saveRefilledBankStore(store: RefilledBankStore): void {
  try {
    localStorage.setItem(REFILLED_BANK_KEY, JSON.stringify(store));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('readbuddy_word_bank_updated'));
      window.dispatchEvent(new Event('readbuddy_reading_progress_updated'));
    }
  } catch (err) {
    console.warn('[WordRotation] Could not save refilled bank:', err);
  }
}

export function getLevelBankItems(levelNumber: 1 | 2 | 3 | 4): ReadLevelItem[] {
  const refilled = getRefilledBankStore();
  if (levelNumber === 1) {
    const combined = [...WORD_BANK_LEVEL_1, ...refilled[1]];
    return dedupeLevelItems(combined);
  }
  if (levelNumber === 2) {
    const combined = [...WORD_BANK_LEVEL_2, ...refilled[2]];
    return dedupeLevelItems(combined);
  }
  if (levelNumber === 3) {
    const combined = [...WORD_BANK_LEVEL_3, ...refilled[3]];
    return dedupeLevelItems(combined);
  }
  return LEVEL_4_STORIES;
}

function dedupeLevelItems<T extends ReadLevelItem>(items: T[]): T[] {
  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const norm = normalizeItemText(getItemDisplayText(item));
    if (!item?.id || !norm) continue;
    if (seenIds.has(item.id) || seenTexts.has(norm)) continue;
    seenIds.add(item.id);
    seenTexts.add(norm);
    out.push(item);
  }
  return out;
}

// ============================================================================
// PER-CHILD ROTATION STATE + LEGACY MIGRATION
// ============================================================================

function createEmptyRotationState(): ChildWordRotationState {
  return {
    version: 1,
    migratedLegacy: false,
    records: {},
    recentlyShownIds: [],
    lastSessionItemIdsByLevel: {},
    totalShowCounter: 0,
  };
}

function migrateLegacyDataIntoState(
  state: ChildWordRotationState,
  childId: string
): ChildWordRotationState {
  if (state.migratedLegacy) return state;

  const now = Date.now();
  let changed = false;

  // 1. Migrate per-word performance from aiAdaptiveReadingEngine (readbuddy_child_word_performance_v3)
  try {
    const rawPerf = localStorage.getItem(LEGACY_PERF_KEY);
    if (rawPerf) {
      const allMap = JSON.parse(rawPerf);
      const childPerf = allMap?.[childId] || {};
      const bank1Map = new Map(getLevelBankItems(1).map((i) => [i.id, i]));

      Object.values(childPerf).forEach((p: any) => {
        if (!p?.wordId) return;
        const existing = state.records[p.wordId];
        if (existing) return;

        const bankItem = bank1Map.get(p.wordId);
        const textNorm = normalizeItemText(p.wordText || (bankItem ? getItemDisplayText(bankItem) : p.wordId));
        const lastShownAt = p.lastPracticedDate ? Date.parse(p.lastPracticedDate) || now : null;
        const nextReviewAt = p.nextReviewDate ? Date.parse(p.nextReviewDate) || now : null;
        const consecutive = Number(p.consecutiveSuccesses) || 0;
        const isMastered = p.status === 'MASTERED' || consecutive >= 3;

        state.records[p.wordId] = {
          itemId: p.wordId,
          levelNumber: (p.levelNumber as 1 | 2 | 3 | 4) || 1,
          textNormalized: textNorm,
          timesShown: Math.max(Number(p.attemptsCount) || 0, 1),
          timesCorrect: Number(p.successfulCount) || 0,
          consecutiveCorrect: isMastered ? Math.max(3, consecutive) : consecutive,
          lastShownAt,
          masteredAt: isMastered ? lastShownAt || now : null,
          nextReviewAt: isMastered ? nextReviewAt || now + 7 * DAY_MS : nextReviewAt,
          reviewStage: isMastered ? 2 : consecutive,
          lastWasWrong: p.status === 'NEEDS_PRACTICE',
          shownOrderIndex: 0,
        };
        changed = true;
      });
    }
  } catch {
    // Ignore malformed legacy data
  }

  // 2. Migrate needsPracticeList from readbuddy_reading_progress_v2
  try {
    const rawProg = localStorage.getItem(LEGACY_PROGRESS_KEY);
    if (rawProg) {
      const parsed = JSON.parse(rawProg);
      ([1, 2, 3, 4] as const).forEach((lvl) => {
        const list: string[] = Array.isArray(parsed?.[lvl]?.needsPracticeList)
          ? parsed[lvl].needsPracticeList
          : [];
        const bankMap = new Map(getLevelBankItems(lvl).map((i) => [i.id, i]));
        list.forEach((id) => {
          if (!state.records[id]) {
            const item = bankMap.get(id);
            state.records[id] = {
              itemId: id,
              levelNumber: lvl,
              textNormalized: normalizeItemText(item ? getItemDisplayText(item) : id),
              timesShown: 1,
              timesCorrect: 0,
              consecutiveCorrect: 0,
              lastShownAt: now - DAY_MS,
              masteredAt: null,
              nextReviewAt: now,
              reviewStage: 0,
              lastWasWrong: true,
              shownOrderIndex: 0,
            };
            changed = true;
          }
        });
      });
    }
  } catch {
    // Ignore malformed legacy progress
  }

  state.migratedLegacy = true;
  if (changed) {
    saveChildRotationState(state, childId);
  } else {
    // Mark migrated without overwriting unrelated data
    saveChildRotationState(state, childId);
  }

  return state;
}

export function getChildRotationState(childId?: string): ChildWordRotationState {
  const targetId = childId || getActiveChildId();
  try {
    const raw = localStorage.getItem(ROTATION_STORAGE_KEY);
    const allMap: Record<string, ChildWordRotationState> = raw ? JSON.parse(raw) : {};
    const existing = allMap[targetId];
    if (existing && existing.version === 1) {
      if (!existing.migratedLegacy) {
        return migrateLegacyDataIntoState(existing, targetId);
      }
      return existing;
    }
    const fresh = createEmptyRotationState();
    return migrateLegacyDataIntoState(fresh, targetId);
  } catch {
    return createEmptyRotationState();
  }
}

function saveChildRotationState(state: ChildWordRotationState, childId?: string): void {
  const targetId = childId || getActiveChildId();
  try {
    const raw = localStorage.getItem(ROTATION_STORAGE_KEY);
    const allMap: Record<string, ChildWordRotationState> = raw ? JSON.parse(raw) : {};
    allMap[targetId] = state;
    localStorage.setItem(ROTATION_STORAGE_KEY, JSON.stringify(allMap));
  } catch (err) {
    console.warn('[WordRotation] Could not save rotation state:', err);
  }
}

// ============================================================================
// RECORD SHOWN / ATTEMPT OUTCOME
// ============================================================================

export function recordWordRotationOutcome(
  levelNumber: 1 | 2 | 3 | 4,
  item: ReadLevelItem | { id: string },
  isSuccess: boolean,
  childId?: string
): WordRotationRecord {
  const targetId = childId || getActiveChildId();
  const state = getChildRotationState(targetId);
  const now = Date.now();
  const itemId = item.id;
  const textNormalized = normalizeItemText(getItemDisplayText(item)) || itemId;

  const prev = state.records[itemId];
  const nextCounter = (state.totalShowCounter || 0) + 1;

  const rec: WordRotationRecord = prev
    ? { ...prev }
    : {
        itemId,
        levelNumber,
        textNormalized,
        timesShown: 0,
        timesCorrect: 0,
        consecutiveCorrect: 0,
        lastShownAt: null,
        masteredAt: null,
        nextReviewAt: null,
        reviewStage: 0,
        lastWasWrong: false,
        shownOrderIndex: nextCounter,
      };

  rec.levelNumber = levelNumber;
  rec.textNormalized = textNormalized;
  rec.timesShown += 1;
  rec.lastShownAt = now;
  rec.shownOrderIndex = nextCounter;

  if (isSuccess) {
    rec.timesCorrect += 1;
    rec.consecutiveCorrect += 1;
    rec.lastWasWrong = false;

    if (rec.consecutiveCorrect >= 3) {
      if (!rec.masteredAt) {
        rec.masteredAt = now;
      }
      // Spaced repetition intervals: 1 day, 3 days, 7 days, 14 days
      const intervalIdx = Math.min(rec.reviewStage, SPACED_INTERVAL_DAYS.length - 1);
      const intervalDays = SPACED_INTERVAL_DAYS[intervalIdx];
      rec.nextReviewAt = now + intervalDays * DAY_MS;
      rec.reviewStage = Math.min(SPACED_INTERVAL_DAYS.length, rec.reviewStage + 1);
    } else {
      // Not yet 3 in a row: keep out of immediate rotation via recentlyShown + lastSession,
      // and schedule gentle review in 1 day once attempted
      rec.nextReviewAt = now + DAY_MS;
    }
  } else {
    rec.consecutiveCorrect = 0;
    rec.masteredAt = null;
    rec.reviewStage = 0;
    rec.lastWasWrong = true;
    rec.nextReviewAt = now; // Due immediately once 5-6 other items have been shown in between
  }

  state.records[itemId] = rec;
  state.totalShowCounter = nextCounter;

  // Update recently shown list (last 30 unique items, most recent at end)
  const filteredRecent = (state.recentlyShownIds || []).filter((id) => id !== itemId);
  filteredRecent.push(itemId);
  state.recentlyShownIds = filteredRecent.slice(-RECENTLY_SHOWN_LIMIT);

  saveChildRotationState(state, targetId);
  return rec;
}

/**
 * Mark which items were part of a session so the very next session never shows them
 * (unless a wrong/weak word is due for review AND respects the 5-6 item gap).
 */
export function markLastSessionItems(
  levelNumber: 1 | 2 | 3 | 4,
  itemIds: string[],
  childId?: string
): void {
  const targetId = childId || getActiveChildId();
  const state = getChildRotationState(targetId);
  state.lastSessionItemIdsByLevel = {
    ...(state.lastSessionItemIdsByLevel || {}),
    [levelNumber]: Array.from(new Set(itemIds)),
  };
  saveChildRotationState(state, targetId);
}

// ============================================================================
// SMART WORD SELECTION (Session Queue Builder)
// ============================================================================

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getDefaultSessionSize(levelNumber: 1 | 2 | 3 | 4): number {
  if (levelNumber === 1) return 12;
  if (levelNumber === 2) return 10;
  if (levelNumber === 3) return 10;
  return 3;
}

/**
 * Build a fresh, strictly deduplicated session queue following:
 * - ~70% new / weak items
 * - ~20% spaced-repetition revision due items
 * - ~10% easy confidence-boosters
 * - Never repeat an item in the same session
 * - Never show items from the last 30 recently shown items (until list moves on)
 * - Never show an item from the immediately previous session unless wrong/weak due for review
 * - Wrong items never appear back-to-back: enforce >= 5-6 other items in between
 */
export function buildSmartSessionQueue(
  levelNumber: 1 | 2 | 3 | 4,
  requestedSize?: number,
  childId?: string,
  nowMs: number = Date.now()
): ReadLevelItem[] {
  const targetId = childId || getActiveChildId();
  const state = getChildRotationState(targetId);
  const bank = getLevelBankItems(levelNumber);

  if (bank.length === 0) return [];

  const sessionSize = Math.min(bank.length, requestedSize || getDefaultSessionSize(levelNumber));
  const recentSet = new Set(state.recentlyShownIds || []);
  const lastSessionSet = new Set(state.lastSessionItemIdsByLevel?.[levelNumber] || []);
  const totalCounter = state.totalShowCounter || 0;

  // Partition bank into smart buckets
  const weakDueItems: Array<{ item: ReadLevelItem; gapSinceLast: number; score: number }> = [];
  const unseenItems: ReadLevelItem[] = [];
  const inProgressItems: ReadLevelItem[] = [];
  const revisionDueItems: ReadLevelItem[] = [];
  const confidenceBoosters: ReadLevelItem[] = [];
  const fallbackPool: Array<{ item: ReadLevelItem; lastShown: number }> = [];

  for (const item of bank) {
    const rec = state.records[item.id];
    const inRecent = recentSet.has(item.id);
    const inLastSession = lastSessionSet.has(item.id);

    if (!rec || rec.timesShown === 0) {
      unseenItems.push(item);
      fallbackPool.push({ item, lastShown: 0 });
      continue;
    }

    const gapSinceLast =
      rec.shownOrderIndex > 0 ? Math.max(0, totalCounter - rec.shownOrderIndex) : MIN_WRONG_GAP;
    fallbackPool.push({ item, lastShown: rec.lastShownAt || 0 });

    const isMastered = rec.masteredAt !== null || rec.consecutiveCorrect >= 3;
    const isDueForReview = rec.nextReviewAt !== null && rec.nextReviewAt <= nowMs;

    // 1. Wrong/weak items due for review (highest priority, allowed even if in lastSession as long as gap >= 5-6 via placement)
    if (rec.lastWasWrong && isDueForReview) {
      const errorRate = (rec.timesShown - rec.timesCorrect) / Math.max(1, rec.timesShown);
      weakDueItems.push({ item, gapSinceLast, score: errorRate + (rec.timesShown - rec.timesCorrect) });
      continue;
    }

    // Cross-session rule & last-30 recent rule for non-weak items
    if (inLastSession || inRecent) {
      continue;
    }

    // 2. Spaced-repetition revision items due today
    if (isMastered && isDueForReview) {
      revisionDueItems.push(item);
      continue;
    }

    // 3. Easy confidence boosters (familiar Stage 1 or previously mastered/high-accuracy items)
    const isEasyStage = 'stage' in item && item.stage === 1;
    if ((isMastered || isEasyStage) && rec.timesCorrect >= 1 && !rec.lastWasWrong) {
      confidenceBoosters.push(item);
      continue;
    }

    // 4. Partially practiced (1-2 correct, not yet mastered)
    if (!isMastered) {
      inProgressItems.push(item);
    }
  }

  // Sort weak items by error severity, shuffle unseen/revision/confidence for variety
  weakDueItems.sort((a, b) => b.score - a.score);
  const shuffledUnseen = shuffleArray(unseenItems);
  const shuffledInProgress = shuffleArray(inProgressItems);
  const shuffledRevision = shuffleArray(revisionDueItems);
  const shuffledConfidence = shuffleArray(confidenceBoosters);

  // For Stage progression in Level 1: gently weight Stage 1 -> 4 early, while keeping variety
  if (levelNumber === 1) {
    shuffledUnseen.sort((a, b) => {
      const sa = ('stage' in a ? a.stage : 2) + Math.random() * 1.6;
      const sb = ('stage' in b ? b.stage : 2) + Math.random() * 1.6;
      return sa - sb;
    });
  }

  const chosen: ReadLevelItem[] = [];
  const chosenIds = new Set<string>();
  const chosenTexts = new Set<string>();

  const tryAdd = (item: ReadLevelItem): boolean => {
    if (chosen.length >= sessionSize) return false;
    const norm = normalizeItemText(getItemDisplayText(item));
    if (!item?.id || !norm) return false;
    if (chosenIds.has(item.id) || chosenTexts.has(norm)) return false;
    chosenIds.add(item.id);
    chosenTexts.add(norm);
    chosen.push(item);
    return true;
  };

  // Quotas: ~70% new/weak, ~20% revision, ~10% confidence-boosters
  const newWeakQuota = Math.max(1, Math.round(sessionSize * 0.7));
  const revisionQuota = sessionSize >= 5 ? Math.max(1, Math.round(sessionSize * 0.2)) : 0;
  const confidenceQuota = sessionSize >= 5 ? Math.max(1, sessionSize - newWeakQuota - revisionQuota) : 0;

  // Step A: Reserve non-weak fillers first? Actually pick weak items, unseen items, revision, confidence!
  // Hold weak items whose gapSinceLast < MIN_WRONG_GAP separately so we insert them at index >= (MIN_WRONG_GAP - gapSinceLast)
  const deferredWeak: Array<{ item: ReadLevelItem; minPos: number }> = [];
  let newWeakAdded = 0;

  for (const w of weakDueItems) {
    if (newWeakAdded >= Math.ceil(newWeakQuota * 0.5)) break; // Cap weak items at ~half of new/weak slot so fresh words keep coming
    const requiredMinPos = Math.max(0, MIN_WRONG_GAP - w.gapSinceLast);
    if (requiredMinPos > 0 && requiredMinPos < sessionSize) {
      deferredWeak.push({ item: w.item, minPos: requiredMinPos });
      newWeakAdded++;
    } else if (requiredMinPos === 0) {
      if (tryAdd(w.item)) newWeakAdded++;
    }
  }

  // Step B: Fill remaining ~70% new/weak quota with unseen + in-progress items
  for (const item of [...shuffledUnseen, ...shuffledInProgress]) {
    if (newWeakAdded >= newWeakQuota) break;
    if (tryAdd(item)) newWeakAdded++;
  }

  // Step C: ~20% revision due items
  let revAdded = 0;
  for (const item of shuffledRevision) {
    if (revAdded >= revisionQuota) break;
    if (tryAdd(item)) revAdded++;
  }

  // Step D: ~10% confidence boosters
  let confAdded = 0;
  for (const item of shuffledConfidence) {
    if (confAdded >= confidenceQuota) break;
    if (tryAdd(item)) confAdded++;
  }

  // Step E: Top up remaining slots with unseen -> in-progress -> revision -> confidence -> least-recently-shown fallback
  for (const item of [
    ...shuffledUnseen,
    ...shuffledInProgress,
    ...shuffledRevision,
    ...shuffledConfidence,
  ]) {
    if (chosen.length >= sessionSize - deferredWeak.length) break;
    tryAdd(item);
  }

  // Insert deferred weak items at >= minPos (ensuring 5-6 other items between consecutive appearances)
  for (const dw of deferredWeak) {
    if (chosen.length >= sessionSize) break;
    const norm = normalizeItemText(getItemDisplayText(dw.item));
    if (chosenIds.has(dw.item.id) || chosenTexts.has(norm)) continue;
    const insertAt = Math.min(chosen.length, Math.max(dw.minPos, Math.min(chosen.length, MIN_WRONG_GAP)));
    chosen.splice(insertAt, 0, dw.item);
    chosenIds.add(dw.item.id);
    chosenTexts.add(norm);
  }

  // Ultra fallback (for very small banks like Level 4 with 3 stories, or if >95% of bank is inside last 30):
  if (chosen.length < sessionSize) {
    const sortedFallback = fallbackPool
      .filter((f) => !chosenIds.has(f.item.id))
      .sort((a, b) => {
        // Respect lastSession exclusion for non-weak items whenever possible
        const aLast = lastSessionSet.has(a.item.id) && !state.records[a.item.id]?.lastWasWrong ? 1 : 0;
        const bLast = lastSessionSet.has(b.item.id) && !state.records[b.item.id]?.lastWasWrong ? 1 : 0;
        if (aLast !== bLast) return aLast - bLast;
        return a.lastShown - b.lastShown;
      });
    for (const f of sortedFallback) {
      if (chosen.length >= sessionSize) break;
      tryAdd(f.item);
    }
  }

  // Record this session's IDs as lastSession for the next session
  markLastSessionItems(
    levelNumber,
    chosen.map((i) => i.id),
    targetId
  );

  return chosen;
}

/**
 * Rehydrate an explicit list of item IDs (used on browser refresh mid-session so the child
 * resumes the exact session list at the exact saved index without reshuffling).
 */
export function resolveSessionItemsByIds(
  levelNumber: 1 | 2 | 3 | 4,
  ids: string[]
): ReadLevelItem[] {
  const bankMap = new Map(getLevelBankItems(levelNumber).map((item) => [item.id, item]));
  const seen = new Set<string>();
  const resolved: ReadLevelItem[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const found = bankMap.get(id);
    if (found) {
      seen.add(id);
      resolved.push(found);
    }
  }
  return resolved;
}

// ============================================================================
// AUTO-REFILL WITH GEMINI (Silent background check when < 20 unseen remain)
// ============================================================================

export function getUnseenCountForLevel(
  levelNumber: 1 | 2 | 3 | 4,
  childId?: string
): number {
  const targetId = childId || getActiveChildId();
  const state = getChildRotationState(targetId);
  const bank = getLevelBankItems(levelNumber);
  return bank.filter((item) => !state.records[item.id] || state.records[item.id].timesShown === 0).length;
}

export async function checkAndRefillWordBank(
  levelNumber: 1 | 2 | 3 | 4,
  childId?: string
): Promise<number> {
  // Stories (Level 4) stay static; auto-refill applies to Levels 1, 2, 3
  if (levelNumber === 4) return 0;

  const targetId = childId || getActiveChildId();
  const unseenCount = getUnseenCountForLevel(levelNumber, targetId);
  if (unseenCount >= 20) return 0;

  // Offline check: silently fall back to existing bank
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 0;
  }

  // Deduplicate concurrent calls and respect failure cooldown
  if (refillInFlight[levelNumber]) {
    return refillInFlight[levelNumber]!;
  }
  const lastTry = refillLastAttemptAt[levelNumber] || 0;
  if (Date.now() - lastTry < REFILL_COOLDOWN_MS) {
    return 0;
  }

  refillLastAttemptAt[levelNumber] = Date.now();

  const task = (async () => {
    try {
      const existingItems = getLevelBankItems(levelNumber);
      const excludeItems = existingItems.map((item) => getItemDisplayText(item)).filter(Boolean);
      const existingNormSet = new Set(excludeItems.map(normalizeItemText));

      const response = await fetch('/api/refill-word-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          levelNumber,
          excludeItems,
          count: 30,
        }),
      });

      if (!response.ok) return 0;
      const data = await response.json();
      const candidates: any[] = Array.isArray(data?.items) ? data.items : [];
      if (candidates.length === 0) return 0;

      const store = getRefilledBankStore();
      const now = Date.now();
      let addedCount = 0;

      if (levelNumber === 1) {
        candidates.forEach((c, idx) => {
          const text = typeof c?.text === 'string' ? c.text.trim().toLowerCase() : '';
          const norm = normalizeItemText(text);
          if (!norm || norm.includes(' ') || existingNormSet.has(norm)) return;
          existingNormSet.add(norm);
          const stageNum = ([1, 2, 3, 4].includes(Number(c.stage)) ? Number(c.stage) : 3) as 1 | 2 | 3 | 4;
          const meta = getStageMeta(stageNum);
          store[1].push({
            id: `gem_l1_${now}_${idx}_${norm.replace(/[^a-z0-9]/g, '')}`,
            word: text,
            stage: stageNum,
            stageName: meta.en,
            stageNameHi: meta.hi,
            category: c.category || 'Daily Practice',
            targetPhoneme: `/${text[0]}/`,
            phonicsPattern: c.focusSkill || 'WORD',
            syllableCount: text.length > 6 ? 2 : 1,
            meaningEn: c.meaningEn || text,
            meaningHi: c.meaningHi || text,
            exampleSentenceEn: `Say the word "${text}" clearly.`,
            exampleSentenceHi: `"${text}" शब्द को स्पष्ट बोलें।`,
            visualEmoji: c.visualEmoji || '📘',
            addedAt: now,
          });
          addedCount++;
        });
      } else if (levelNumber === 2) {
        candidates.forEach((c, idx) => {
          const text = typeof c?.text === 'string' ? c.text.trim().replace(/\s+/g, ' ') : '';
          const norm = normalizeItemText(text);
          const wc = text.split(' ').length;
          if (!norm || wc < 2 || wc > 3 || existingNormSet.has(norm)) return;
          existingNormSet.add(norm);
          store[2].push({
            id: `gem_l2_${now}_${idx}`,
            phrase: text,
            wordCount: wc,
            category: c.category || 'Phrases',
            meaningEn: c.meaningEn || text,
            meaningHi: c.meaningHi || text,
            visualEmoji: c.visualEmoji || '🔗',
            words: text.split(' '),
            addedAt: now,
          });
          addedCount++;
        });
      } else if (levelNumber === 3) {
        candidates.forEach((c, idx) => {
          let text = typeof c?.text === 'string' ? c.text.trim().replace(/\s+/g, ' ') : '';
          if (text && !/[.!?]$/.test(text)) text = `${text}.`;
          const norm = normalizeItemText(text);
          const words = text.replace(/[.!?]+$/g, '').split(' ').filter(Boolean);
          if (!norm || words.length < 3 || words.length > 8 || existingNormSet.has(norm)) return;
          existingNormSet.add(norm);
          store[3].push({
            id: `gem_l3_${now}_${idx}`,
            sentence: text,
            wordCount: words.length,
            category: c.category || 'Sentences',
            meaningEn: c.meaningEn || text,
            meaningHi: c.meaningHi || text,
            words,
            focusSkill: c.focusSkill || 'Reading Fluency',
            addedAt: now,
          });
          addedCount++;
        });
      }

      if (addedCount > 0) {
        saveRefilledBankStore(store);
      }
      return addedCount;
    } catch {
      // Silently fall back to existing bank — never show error to the child
      return 0;
    } finally {
      refillInFlight[levelNumber] = null;
    }
  })();

  refillInFlight[levelNumber] = task;
  return task;
}

// ============================================================================
// PARENT STATS & RESET REPETITION HISTORY
// ============================================================================

export function getMasteredItemIdsForLevel(
  levelNumber: 1 | 2 | 3 | 4,
  childId?: string
): string[] {
  const targetId = childId || getActiveChildId();
  const state = getChildRotationState(targetId);
  const bankIds = new Set(getLevelBankItems(levelNumber).map((i) => i.id));
  const mastered: string[] = [];

  for (const rec of Object.values(state.records)) {
    if (rec.levelNumber === levelNumber && bankIds.has(rec.itemId)) {
      if (rec.masteredAt !== null || rec.consecutiveCorrect >= 3) {
        mastered.push(rec.itemId);
      }
    }
  }
  return mastered;
}

export function getPracticedItemIdsForLevel(
  levelNumber: 1 | 2 | 3 | 4,
  childId?: string
): string[] {
  const targetId = childId || getActiveChildId();
  const state = getChildRotationState(targetId);
  const bankIds = new Set(getLevelBankItems(levelNumber).map((i) => i.id));
  const practiced: string[] = [];

  for (const rec of Object.values(state.records)) {
    if (rec.levelNumber === levelNumber && bankIds.has(rec.itemId) && rec.timesShown > 0) {
      practiced.push(rec.itemId);
    }
  }
  return practiced;
}

export function getParentWordBankStats(childId?: string): ParentWordBankStats {
  const targetId = childId || getActiveChildId();
  const state = getChildRotationState(targetId);
  const refilled = getRefilledBankStore();
  const now = Date.now();
  const oneWeekAgo = now - 7 * DAY_MS;

  const l1 = getLevelBankItems(1);
  const l2 = getLevelBankItems(2);
  const l3 = getLevelBankItems(3);
  const l4 = getLevelBankItems(4);

  const newThisWeek =
    refilled[1].filter((i) => i.addedAt >= oneWeekAgo).length +
    refilled[2].filter((i) => i.addedAt >= oneWeekAgo).length +
    refilled[3].filter((i) => i.addedAt >= oneWeekAgo).length;

  let dueToday = 0;
  let masteredTotal = 0;
  for (const rec of Object.values(state.records)) {
    if (rec.masteredAt !== null || rec.consecutiveCorrect >= 3) {
      masteredTotal++;
    }
    if (
      (rec.lastWasWrong && (rec.nextReviewAt === null || rec.nextReviewAt <= now)) ||
      (rec.nextReviewAt !== null && rec.nextReviewAt <= now && rec.timesShown > 0)
    ) {
      dueToday++;
    }
  }

  return {
    totalWordsInBank: l1.length + l2.length + l3.length + l4.length,
    levelCounts: {
      1: l1.length,
      2: l2.length,
      3: l3.length,
      4: l4.length,
    },
    newWordsAddedThisWeek: newThisWeek,
    wordsDueForRevisionToday: dueToday,
    masteredTotal,
    unseenLevel1Count: getUnseenCountForLevel(1, targetId),
  };
}

/**
 * Reset repetition history for a child (keeps word bank, stars, audio recordings, child ID safe).
 */
export function resetWordRepetitionHistory(childId?: string): void {
  const targetId = childId || getActiveChildId();
  const fresh: ChildWordRotationState = {
    ...createEmptyRotationState(),
    migratedLegacy: true, // Prevent immediate re-import from legacy keys
  };
  saveChildRotationState(fresh, targetId);

  // Also clear active level session caches so the child gets a fresh rotation immediately
  try {
    ([1, 2, 3, 4] as const).forEach((lvl) => {
      localStorage.removeItem(`readbuddy_level_${lvl}_current_index`);
      localStorage.removeItem(`readbuddy_level_${lvl}_session_ids_${targetId}`);
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('readbuddy_word_bank_updated'));
      window.dispatchEvent(new Event('readbuddy_reading_progress_updated'));
    }
  } catch {
    // ignore
  }
}
