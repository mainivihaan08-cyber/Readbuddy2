/**
 * ReadBuddy - Word Mismatch Log Service
 *
 * Logs { expected, heardAlternatives, timestamp } whenever a spoken word is marked wrong
 * (and has actual heard speech), aggregates the most frequent mismatches for Parents,
 * and allows one-tap "Add as accepted alias" directly from the Parent screen.
 */

import { isHomophoneOrAliasMatch } from '../data/homophones';

export interface WordMismatchEntry {
  expected: string;
  heardAlternatives: string[];
  timestamp: number;
}

export interface FrequentMismatchSummary {
  expected: string;
  heard: string;
  count: number;
  lastTimestamp: number;
  heardAlternatives: string[];
}

const MISMATCH_LOG_STORAGE_KEY = 'readbuddy_word_mismatch_log_v1';
const MAX_MISMATCH_LOG_ENTRIES = 500;

function normalizeToken(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?"'’।]/g, '')
    .trim();
}

function isPlaceholderSpeech(text: string): boolean {
  const t = (text || '').trim().toLowerCase();
  return (
    !t ||
    t.startsWith('(') ||
    t.includes('no voice detected') ||
    t.includes('unclear') ||
    t.includes('silence')
  );
}

export function getWordMismatchLogs(): WordMismatchEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(MISMATCH_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordWordMismatch(
  expected: string,
  heardAlternatives: string[]
): void {
  const cleanExp = normalizeToken(expected);
  const validHeard = Array.from(
    new Set(
      (heardAlternatives || [])
        .map((h) => h.trim())
        .filter((h) => !isPlaceholderSpeech(h))
    )
  ).slice(0, 5);

  if (!cleanExp || validHeard.length === 0) return;

  try {
    const logs = getWordMismatchLogs();
    logs.push({
      expected: cleanExp,
      heardAlternatives: validHeard,
      timestamp: Date.now(),
    });
    const trimmed = logs.slice(-MAX_MISMATCH_LOG_ENTRIES);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MISMATCH_LOG_STORAGE_KEY, JSON.stringify(trimmed));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('readbuddy_mismatch_log_updated'));
    }
  } catch {
    // ignore storage failures
  }
}

export function getTopFrequentMismatches(limit = 15): FrequentMismatchSummary[] {
  const logs = getWordMismatchLogs();
  const countsMap = new Map<string, FrequentMismatchSummary>();

  for (const entry of logs) {
    const exp = normalizeToken(entry.expected);
    const primaryHeard = normalizeToken(entry.heardAlternatives?.[0] || '');
    if (!exp || !primaryHeard || exp === primaryHeard) continue;

    // Skip if already accepted in built-in or custom alias map
    if (isHomophoneOrAliasMatch(exp, primaryHeard)) continue;

    const key = `${exp}::${primaryHeard}`;
    const existing = countsMap.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastTimestamp = Math.max(existing.lastTimestamp, entry.timestamp || 0);
      for (const alt of entry.heardAlternatives || []) {
        const cleanAlt = normalizeToken(alt);
        if (cleanAlt && !existing.heardAlternatives.includes(cleanAlt)) {
          existing.heardAlternatives.push(cleanAlt);
        }
      }
    } else {
      countsMap.set(key, {
        expected: exp,
        heard: primaryHeard,
        count: 1,
        lastTimestamp: entry.timestamp || Date.now(),
        heardAlternatives: Array.from(
          new Set((entry.heardAlternatives || []).map(normalizeToken).filter(Boolean))
        ),
      });
    }
  }

  return Array.from(countsMap.values())
    .sort((a, b) => b.count - a.count || b.lastTimestamp - a.lastTimestamp)
    .slice(0, limit);
}

export function clearWordMismatchLogs(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(MISMATCH_LOG_STORAGE_KEY);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('readbuddy_mismatch_log_updated'));
    }
  } catch {
    // ignore
  }
}
