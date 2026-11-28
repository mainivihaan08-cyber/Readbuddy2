export interface ParsedGroup {
  groupNumber: number;
  name: string;
  targetSound: string;
  words: string[];
}
export interface ParsedPage {
  otherText: string;
  groups: ParsedGroup[];
  unsortedWords: string[];
  uniqueCount: number;
  totalOccurrences: number;
}

const HEADING = /Group\s*(\d+)\s*[-\u2013\u2014:]\s*(.+?)\s*\(([^)]+)\)/giu;

function tokenize(text: string): string[] {
  return text
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{M}\p{N}']+|[^\p{L}\p{M}\p{N}']+$/gu, ''))
    .filter((t) => t.length > 0);
}

export function parsePracticePage(rawText: string): ParsedPage {
  const text = (rawText || '').replace(/\s+/g, ' ').trim();
  const matches = Array.from(text.matchAll(HEADING));
  const groups: ParsedGroup[] = [];
  let otherText = text;
  let unsortedWords: string[] = [];

  if (matches.length === 0) {
    unsortedWords = tokenize(text);
  } else {
    otherText = text.slice(0, matches[0].index).trim();
    matches.forEach((m, i) => {
      const start = (m.index as number) + m[0].length;
      const end = i + 1 < matches.length ? (matches[i + 1].index as number) : text.length;
      groups.push({
        groupNumber: parseInt(m[1], 10),
        name: m[2].trim(),
        targetSound: m[3].trim(),
        words: tokenize(text.slice(start, end)),
      });
    });
  }

  const all = [...groups.flatMap((g) => g.words), ...unsortedWords];
  const unique = new Set(all.map((w) => w.toLowerCase()));
  return {
    otherText,
    groups,
    unsortedWords,
    uniqueCount: unique.size,
    totalOccurrences: all.length,
  };
}
