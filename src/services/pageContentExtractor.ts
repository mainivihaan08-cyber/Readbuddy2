import { AppLanguage } from '../types';
import { parsePracticePage } from './parsePracticePage';

export type ExtractedItemRole = 'practice_word' | 'group_heading' | 'title' | 'instruction' | 'other';

export interface GroupHeadingInfo {
  groupNumber?: number;
  rawHeading: string;
  headingText: string;
  exampleWord?: string;
  targetSound?: string;
}

export interface ExtractedPracticeWord {
  id: string;
  word: string; // e.g. "pin" (lowercase as printed under picture cards)
  displayWord: string;
  groupNumber?: number;
  groupHeading?: string;
  targetSound?: string; // e.g. "short i"
  sourcePage: number;
  sourceOccurrence: number;
  isUncertain?: boolean;
  confidence: number;
  verified: boolean;
  selected?: boolean; // For parent review tick box
}

export interface UniquePracticeWordInfo {
  word: string;
  displayWord: string;
  totalOccurrences: number;
  groups: number[];
  targetSounds: string[];
  isUncertain?: boolean;
}

export interface ExtractedWordGroup {
  groupNumber: number;
  headingText: string;
  exampleWord?: string;
  targetSound?: string;
  practiceWords: ExtractedPracticeWord[];
  twoWordPairs: string[]; // Consecutive pairs made strictly inside this group
}

export interface OtherPageTextItem {
  id: string;
  role: 'title' | 'instruction' | 'group_heading' | 'other';
  text: string;
  groupNumber?: number;
  targetSound?: string;
  canBeSentence?: boolean;
  selectedAsSentence?: boolean;
}

export interface PageReadingSentence {
  id: string;
  text: string;
  isFromStory: boolean;
  isInstruction: boolean;
  selected?: boolean;
}

export interface PairsFromPageWords {
  id: string;
  phrase: string;
  groupNumber: number;
  targetSound?: string;
  selected?: boolean;
}

export interface ParsedPageContentResult {
  rawExtractedText: string;
  pageTitle?: string;
  instructions: string[];
  groups: ExtractedWordGroup[];
  allPracticeWords: ExtractedPracticeWord[];
  uniquePracticeWords: UniquePracticeWordInfo[];
  words: string[]; // Backward compatible unique practice words list
  uniqueWordCount: number;
  totalWordCount: number;
  occurrenceSummary: string; // e.g. "19 practice words (20 on page, 'pin' appears twice)"
  pairsFromPageWords: PairsFromPageWords[];
  twoWordPhrases: string[]; // Backward compatible list of pairs
  lines: string[]; // Story sentences
  readingSentences: PageReadingSentence[];
  paragraphs: string[];
  otherTextItems: OtherPageTextItem[];
  uncertainWords: string[];
  debugInfo: {
    rawText: string;
    extractedWords: ExtractedPracticeWord[];
    verifiedWords: string[];
    uncertainWords: string[];
    generatedWords: string[]; // ALWAYS EMPTY
  };
  aiRecommendedPractice?: {
    recommendedWords: string[];
    phonicsPatterns: string[];
    explanation: string;
  };
  // Single item helpers
  oneWord?: string;
  twoWords?: string;
  line?: string;
  paragraph?: string;
}

/**
 * Cleans a word token while preserving alphabets and Devanagari script characters.
 */
export function cleanSourceWord(rawWord: string, language: AppLanguage = 'en'): string {
  if (!rawWord) return '';
  if (language === 'hi') {
    return rawWord
      .replace(/^[^\u0900-\u097Fa-zA-Z0-9]+/, '')
      .replace(/[^\u0900-\u097Fa-zA-Z0-9]+$/, '')
      .trim();
  }
  return rawWord
    .replace(/^[^a-zA-Z0-9]+/, '')
    .replace(/[^a-zA-Z0-9]+$/, '')
    .trim();
}

/**
 * Parses a group heading line into groupNumber, exampleWord, and targetSound
 * e.g. "Group 1 - PIN (short i)" -> { groupNumber: 1, exampleWord: "PIN", targetSound: "short i" }
 */
export function parseGroupHeading(heading: string): GroupHeadingInfo {
  const clean = heading.trim();
  let groupNumber: number | undefined;
  let targetSound: string | undefined;
  let exampleWord: string | undefined;

  // Detect group number: "Group 1", "Group 2", "1. ", "Group A"
  const groupMatch = clean.match(/(?:Group|समूह|Set|Unit|Part|Lesson)\s*([0-9]+)|^([0-9]+)[\.\:\-\–\—]/i);
  if (groupMatch) {
    groupNumber = parseInt(groupMatch[1] || groupMatch[2], 10);
  }

  // Detect target sound inside parentheses e.g. "(short i)", "(short e)", "(sh sound)", "(P / L)"
  const parenMatch = clean.match(/\(([^)]+)\)/);
  if (parenMatch) {
    targetSound = parenMatch[1].trim();
  } else {
    // Fallback detection for sound descriptions
    const soundDescMatch = clean.match(/(?:short|long)\s+[a-zA-Z]|(?:[a-zA-Z]+(?:\s*\/\s*[a-zA-Z]+)+|[a-zA-Z]+)\s+sound/i);
    if (soundDescMatch) {
      targetSound = soundDescMatch[0].trim();
    }
  }

  // Detect example word e.g. "PIN", "PEN", "SUN", "SHIP"
  const textWithoutParen = clean.replace(/\([^)]+\)/g, '');
  const headingTokens = textWithoutParen.split(/[\s\-\–\—:\.]+/).filter(Boolean);
  for (const w of headingTokens) {
    if (!/^(?:group|समूह|set|unit|part|lesson|[0-9]+)$/i.test(w) && w.length >= 2) {
      exampleWord = w;
      break;
    }
  }

  return {
    groupNumber,
    rawHeading: clean,
    headingText: clean,
    exampleWord,
    targetSound,
  };
}

/**
 * Deterministic, rule-based parser for raw OCR page text.
 * Strictly source-grounded. Never generates, replaces or invents words.
 */
export function parseSourcePageText(
  rawText: string,
  language: AppLanguage = 'en',
  pageNumber: number = 1,
  uncertainWordsList: string[] = []
): ParsedPageContentResult {
  const cleanRawText = (rawText || '').trim();

  // Rule 1: Show "No readable text was detected" ONLY if rawText is empty.
  if (!cleanRawText) {
    return {
      rawExtractedText: '',
      pageTitle: '',
      instructions: [],
      groups: [],
      allPracticeWords: [],
      uniquePracticeWords: [],
      words: [],
      uniqueWordCount: 0,
      totalWordCount: 0,
      occurrenceSummary: '0 practice words',
      pairsFromPageWords: [],
      twoWordPhrases: [],
      lines: [],
      readingSentences: [],
      paragraphs: [],
      otherTextItems: [],
      uncertainWords: [],
      debugInfo: {
        rawText: '',
        extractedWords: [],
        verifiedWords: [],
        uncertainWords: [],
        generatedWords: [],
      },
    };
  }

  // Call parsePracticePage right after raw text is obtained
  const parsedPage = parsePracticePage(cleanRawText);

  const uncertainSet = new Set(uncertainWordsList.map(w => cleanSourceWord(w, language).toLowerCase()));
  const otherTextItems: OtherPageTextItem[] = [];
  const groups: ExtractedWordGroup[] = [];
  const allPracticeWords: ExtractedPracticeWord[] = [];
  const pairsFromPageWords: PairsFromPageWords[] = [];

  let pageTitle = '';
  const instructions: string[] = [];
  let occurrenceCounter = 0;

  // 1. Process otherText (Title & Instructions)
  if (parsedPage.otherText) {
    const lines = parsedPage.otherText.split(/(?<=\.|!|\?)\s+|\r?\n+/).map(l => l.trim()).filter(Boolean);
    lines.forEach((line, idx) => {
      if (idx === 0 && /(?:practice|lesson|words|phonics|reading|chapter|अध्याय|पाठ)/i.test(line)) {
        pageTitle = line;
        otherTextItems.push({
          id: `title-${idx}`,
          role: 'title',
          text: line,
        });
      } else {
        instructions.push(line);
        otherTextItems.push({
          id: `inst-${idx}`,
          role: 'instruction',
          text: line,
          canBeSentence: true,
          selectedAsSentence: false,
        });
      }
    });
    if (otherTextItems.length === 0 && parsedPage.otherText) {
      instructions.push(parsedPage.otherText);
      otherTextItems.push({
        id: `inst-0`,
        role: 'instruction',
        text: parsedPage.otherText,
        canBeSentence: true,
        selectedAsSentence: false,
      });
    }
  }

  // 2. Process groups
  if (parsedPage.groups && parsedPage.groups.length > 0) {
    parsedPage.groups.forEach((grp) => {
      const groupNum = grp.groupNumber;
      const headingText = `Group ${groupNum} - ${grp.name} (${grp.targetSound})`;
      const targetSound = grp.targetSound;
      const exampleWord = grp.name;

      otherTextItems.push({
        id: `heading-${groupNum}`,
        role: 'group_heading',
        text: headingText,
        groupNumber: groupNum,
        targetSound,
      });

      const grpPracticeWords: ExtractedPracticeWord[] = [];
      grp.words.forEach((rawW) => {
        const cleaned = cleanSourceWord(rawW, language).toLowerCase();
        if (!cleaned) return;
        if (language === 'en' && !/[a-zA-Z]/.test(cleaned)) return;
        if (language === 'hi' && !/[\u0900-\u097F]/.test(cleaned) && !/[a-zA-Z]/.test(cleaned)) return;

        occurrenceCounter++;
        const isUncertain = uncertainSet.has(cleaned);

        const pItem: ExtractedPracticeWord = {
          id: `pw-${groupNum}-${occurrenceCounter}-${cleaned}`,
          word: cleaned,
          displayWord: cleaned,
          groupNumber: groupNum,
          groupHeading: headingText,
          targetSound,
          sourcePage: pageNumber,
          sourceOccurrence: occurrenceCounter,
          isUncertain,
          confidence: isUncertain ? 0.6 : 0.98,
          verified: true,
          selected: true,
        };

        grpPracticeWords.push(pItem);
        allPracticeWords.push(pItem);
      });

      // Build 2-word pairs ONLY from consecutive practice words inside this group
      const grpPairs: string[] = [];
      for (let pIdx = 0; pIdx < grpPracticeWords.length - 1; pIdx++) {
        const w1 = grpPracticeWords[pIdx].word;
        const w2 = grpPracticeWords[pIdx + 1].word;
        if (w1 && w2) {
          const pairStr = `${w1} ${w2}`;
          grpPairs.push(pairStr);
          pairsFromPageWords.push({
            id: `pair-${groupNum}-${pIdx}-${w1}-${w2}`,
            phrase: pairStr,
            groupNumber: groupNum,
            targetSound,
            selected: true,
          });
        }
      }

      groups.push({
        groupNumber: groupNum,
        headingText,
        exampleWord,
        targetSound,
        practiceWords: grpPracticeWords,
        twoWordPairs: grpPairs,
      });
    });
  } else if (parsedPage.unsortedWords && parsedPage.unsortedWords.length > 0) {
    // Unsorted words when NO "Group" headings exist
    const unsortedWords: ExtractedPracticeWord[] = [];
    parsedPage.unsortedWords.forEach((rawW) => {
      const cleaned = cleanSourceWord(rawW, language).toLowerCase();
      if (!cleaned) return;
      if (language === 'en' && !/[a-zA-Z]/.test(cleaned)) return;
      if (language === 'hi' && !/[\u0900-\u097F]/.test(cleaned) && !/[a-zA-Z]/.test(cleaned)) return;

      occurrenceCounter++;
      const isUncertain = uncertainSet.has(cleaned);

      const pItem: ExtractedPracticeWord = {
        id: `pw-1-${occurrenceCounter}-${cleaned}`,
        word: cleaned,
        displayWord: cleaned,
        groupNumber: 1,
        groupHeading: 'Unsorted words found on page',
        targetSound: '',
        sourcePage: pageNumber,
        sourceOccurrence: occurrenceCounter,
        isUncertain,
        confidence: isUncertain ? 0.6 : 0.98,
        verified: true,
        selected: true,
      };

      unsortedWords.push(pItem);
      allPracticeWords.push(pItem);
    });

    const unsortedPairs: string[] = [];
    for (let pIdx = 0; pIdx < unsortedWords.length - 1; pIdx++) {
      const w1 = unsortedWords[pIdx].word;
      const w2 = unsortedWords[pIdx + 1].word;
      if (w1 && w2) {
        const pairStr = `${w1} ${w2}`;
        unsortedPairs.push(pairStr);
        pairsFromPageWords.push({
          id: `pair-1-${pIdx}-${w1}-${w2}`,
          phrase: pairStr,
          groupNumber: 1,
          targetSound: '',
          selected: true,
        });
      }
    }

    groups.push({
      groupNumber: 1,
      headingText: 'Unsorted words found on page',
      practiceWords: unsortedWords,
      twoWordPairs: unsortedPairs,
    });
  }

  // Calculate unique words and occurrence details
  const wordMap = new Map<string, { displayWord: string; occurrences: number; groups: Set<number>; targetSounds: Set<string>; isUncertain: boolean }>();

  allPracticeWords.forEach((pw) => {
    const key = pw.word.toLowerCase();
    if (!wordMap.has(key)) {
      wordMap.set(key, {
        displayWord: pw.word,
        occurrences: 1,
        groups: new Set(pw.groupNumber ? [pw.groupNumber] : []),
        targetSounds: new Set(pw.targetSound ? [pw.targetSound] : []),
        isUncertain: !!pw.isUncertain,
      });
    } else {
      const entry = wordMap.get(key)!;
      entry.occurrences++;
      if (pw.groupNumber) entry.groups.add(pw.groupNumber);
      if (pw.targetSound) entry.targetSounds.add(pw.targetSound);
      if (pw.isUncertain) entry.isUncertain = true;
    }
  });

  const uniquePracticeWords: UniquePracticeWordInfo[] = [];
  const wordsList: string[] = [];
  const duplicateDetails: string[] = [];

  for (const [key, entry] of wordMap.entries()) {
    uniquePracticeWords.push({
      word: key,
      displayWord: entry.displayWord,
      totalOccurrences: entry.occurrences,
      groups: Array.from(entry.groups),
      targetSounds: Array.from(entry.targetSounds),
      isUncertain: entry.isUncertain,
    });
    wordsList.push(entry.displayWord);

    if (entry.occurrences > 1) {
      duplicateDetails.push(`'${entry.displayWord}' appears ${entry.occurrences === 2 ? 'twice' : `${entry.occurrences} times`}`);
    }
  }

  const totalOccurrences = allPracticeWords.length;
  const uniqueCount = uniquePracticeWords.length;
  let occurrenceSummary = `${uniqueCount} practice words`;
  if (totalOccurrences !== uniqueCount) {
    const dupStr = duplicateDetails.length > 0 ? `, ${duplicateDetails.join(', ')}` : '';
    occurrenceSummary = `${uniqueCount} practice words (${totalOccurrences} on page${dupStr})`;
  } else {
    occurrenceSummary = `${uniqueCount} practice words (${totalOccurrences} on page)`;
  }

  const twoWordPhrases = pairsFromPageWords.map(p => p.phrase);

  return {
    rawExtractedText: cleanRawText,
    pageTitle,
    instructions,
    groups,
    allPracticeWords,
    uniquePracticeWords,
    words: wordsList,
    uniqueWordCount: uniqueCount,
    totalWordCount: totalOccurrences,
    occurrenceSummary,
    pairsFromPageWords,
    twoWordPhrases,
    lines: [],
    readingSentences: [],
    paragraphs: [],
    otherTextItems,
    uncertainWords: Array.from(uncertainSet),
    debugInfo: {
      rawText: cleanRawText,
      extractedWords: allPracticeWords,
      verifiedWords: wordsList,
      uncertainWords: Array.from(uncertainSet),
      generatedWords: [], // Strictly empty
    },
    oneWord: wordsList[0] || '',
    twoWords: twoWordPhrases[0] || '',
    line: '',
  };
}

export function parseStructuredPageContent(
  rawText: string,
  structuredData?: any,
  language: AppLanguage = 'en',
  pageNumber: number = 1
): ParsedPageContentResult {
  return parseSourcePageText(rawText, language, pageNumber, structuredData?.uncertainWords || []);
}
