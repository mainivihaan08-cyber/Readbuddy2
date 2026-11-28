/**
 * ReadBuddy - Professional Structured READ Module Content Database
 * 4 Progressive Levels:
 * Level 1: Single Words Only (Stage 1 to Stage 4)
 * Level 2: Word Combinations (2-3 Words)
 * Level 3: Short Sentences
 * Level 4: Paragraphs & Mini Stories
 */

import { AppLanguage } from '../types';

export interface ReadWordItem {
  id: string;
  word: string;
  stage: 1 | 2 | 3 | 4; // 1: Very Easy, 2: CVC, 3: Complex/Blends, 4: Longer Familiar
  stageName: string;
  stageNameHi: string;
  category: string;
  targetPhoneme?: string;
  phonicsPattern?: string; // e.g. 'SH', 'CH', 'TH', 'BL', 'TR', 'CVC', 'SILENT_E'
  vowelPattern?: string; // e.g. 'SHORT_A', 'SHORT_E', 'SHORT_I', 'SHORT_O', 'SHORT_U'
  syllableCount?: number;
  meaningEn: string;
  meaningHi: string;
  exampleSentenceEn: string;
  exampleSentenceHi: string;
  syllables?: string[];
  visualEmoji?: string;
}

export interface ReadCombinationItem {
  id: string;
  phrase: string;
  wordCount: number;
  category: string;
  meaningEn: string;
  meaningHi: string;
  visualEmoji?: string;
  words: string[];
}

export interface ReadSentenceItem {
  id: string;
  sentence: string;
  wordCount: number;
  category: string;
  meaningEn: string;
  meaningHi: string;
  words: string[];
  focusSkill: string;
}

export interface ReadStoryItem {
  id: string;
  title: string;
  titleHi: string;
  level: number;
  wordCount: number;
  difficulty: 'beginner' | 'intermediate' | 'fluent';
  text: string;
  textHi: string;
  sentences: string[];
  comprehensionQuestions: {
    question: string;
    questionHi: string;
    options: string[];
    correctOptionIndex: number;
  }[];
}

export interface ReadLevelConfig {
  levelNumber: 1 | 2 | 3 | 4;
  name: string;
  nameHi: string;
  subtitle: string;
  subtitleHi: string;
  description: string;
  descriptionHi: string;
  icon: string;
  themeColor: string;
  gradient: string;
  minMasteryRequired: number; // percentage of previous level needed to unlock
}

export const READ_LEVELS_CONFIG: ReadLevelConfig[] = [
  {
    levelNumber: 1,
    name: 'Single Words',
    nameHi: 'एकल शब्द (Single Words)',
    subtitle: 'Build word recognition & clarity one word at a time',
    subtitleHi: 'एक समय में एक शब्द की स्पष्ट पहचान एवं उच्चारण',
    description: 'Stage 1 to 4: Very easy words, CVC patterns, consonant blends, and familiar multi-syllable words. No sentences or phrases.',
    descriptionHi: 'चरण १ से ४: सरल शब्द, CVC ध्वनियाँ, संयुक्त व्यंजन एवं परिचित शब्द।',
    icon: '🔤',
    themeColor: 'indigo',
    gradient: 'from-indigo-600 to-blue-600',
    minMasteryRequired: 0, // Unlocked by default
  },
  {
    levelNumber: 2,
    name: 'Word Combinations',
    nameHi: 'शब्द जोड़ (Word Combinations)',
    subtitle: 'Connect 2 to 3 words smoothly',
    subtitleHi: '२ से ३ शब्दों का सुगम प्रवाह',
    description: 'Transition from single words to short 2-3 word phrases (e.g., "red ball", "big dog", "blue car").',
    descriptionHi: 'एकल शब्दों से छोटे २-३ शब्दों के समूहों पर अभ्यास (उदा. "red ball", "big dog")।',
    icon: '🔗',
    themeColor: 'emerald',
    gradient: 'from-emerald-600 to-teal-600',
    minMasteryRequired: 60,
  },
  {
    levelNumber: 3,
    name: 'Short Sentences',
    nameHi: 'लघु वाक्य (Short Sentences)',
    subtitle: 'Read complete simple sentences with rhythm',
    subtitleHi: 'स्पष्ट गति व लय के साथ पूरे सरल वाक्य पढ़ें',
    description: 'Master short, natural, age-appropriate sentences with high frequency sight words and clear punctuation.',
    descriptionHi: 'स्वाभाविक एवं आसान वाक्यों का सटीक पठन (उदा. "The dog runs.", "I see a cat.")।',
    icon: '📝',
    themeColor: 'amber',
    gradient: 'from-amber-500 to-orange-600',
    minMasteryRequired: 60,
  },
  {
    levelNumber: 4,
    name: 'Paragraphs & Stories',
    nameHi: 'परिच्छेद एवं कहानियाँ (Stories)',
    subtitle: 'Connected fluent reading & comprehension',
    subtitleHi: 'धाराप्रवाह कहानी पठन एवं समझ',
    description: 'Read engaging mini-stories, dialogues, and informational passages with accuracy and confidence.',
    descriptionHi: 'रुचिकर लघु कहानियाँ, संवाद एवं समझ आधारित प्रश्नों के साथ अभ्यास।',
    icon: '📚',
    themeColor: 'purple',
    gradient: 'from-purple-600 to-indigo-700',
    minMasteryRequired: 60,
  },
];

import {
  WORD_BANK_LEVEL_1,
  WORD_BANK_LEVEL_2,
  WORD_BANK_LEVEL_3,
} from './wordBank';

// ============================================================================
// LEVEL 1: SINGLE WORDS DATABASE (Structured in 4 Stages, 345+ words)
// ============================================================================
export const LEVEL_1_SINGLE_WORDS: ReadWordItem[] = WORD_BANK_LEVEL_1;

// ============================================================================
// LEVEL 2: WORD COMBINATIONS (2 to 3 Words, 160+ phrases)
// ============================================================================
export const LEVEL_2_COMBINATIONS: ReadCombinationItem[] = WORD_BANK_LEVEL_2;

// ============================================================================
// LEVEL 3: SHORT SENTENCES (160+ sentences)
// ============================================================================
export const LEVEL_3_SENTENCES: ReadSentenceItem[] = WORD_BANK_LEVEL_3;

// ============================================================================
// LEVEL 4: PARAGRAPHS & MINI STORIES
// ============================================================================
export const LEVEL_4_STORIES: ReadStoryItem[] = [
  {
    id: 'st4_cat_mat',
    title: 'The Cat on the Mat',
    titleHi: 'चटाई पर बिल्ली',
    level: 4,
    wordCount: 28,
    difficulty: 'beginner',
    text: 'A little cat sat on a soft mat. She saw a red ball near the door. The cat ran fast and kicked the ball with joy.',
    textHi: 'एक छोटी बिल्ली मुलायम चटाई पर बैठी थी। उसने दरवाजे के पास एक लाल गेंद देखी। बिल्ली तेज़ दौड़ी और खुशी से गेंद को किक मारी।',
    sentences: [
      'A little cat sat on a soft mat.',
      'She saw a red ball near the door.',
      'The cat ran fast and kicked the ball with joy.'
    ],
    comprehensionQuestions: [
      {
        question: 'Where was the cat sitting?',
        questionHi: 'बिल्ली कहाँ बैठी थी?',
        options: ['On a soft mat', 'In a box', 'On a tree'],
        correctOptionIndex: 0,
      },
      {
        question: 'What color was the ball?',
        questionHi: 'गेंद किस रंग की थी?',
        options: ['Blue', 'Red', 'Yellow'],
        correctOptionIndex: 1,
      }
    ]
  },
  {
    id: 'st4_sunny_park',
    title: 'A Sunny Day at the Park',
    titleHi: 'पार्क में धूप भरा दिन',
    level: 4,
    wordCount: 38,
    difficulty: 'intermediate',
    text: 'Today the bright golden sun shines in the blue sky. Rohan and his friendly brown dog walk to the green park. They play with a flying disc on the grass.',
    textHi: 'आज नीले आसमान में सुनहरा सूरज चमक रहा है। रोहन और उसका भूरा कुत्ता हरे पार्क में जाते हैं। वे घास पर खेल का आनंद लेते हैं।',
    sentences: [
      'Today the bright golden sun shines in the blue sky.',
      'Rohan and his friendly brown dog walk to the green park.',
      'They play with a flying disc on the grass.'
    ],
    comprehensionQuestions: [
      {
        question: 'Who went to the park with Rohan?',
        questionHi: 'रोहन के साथ पार्क कौन गया?',
        options: ['His friendly dog', 'A monkey', 'His teacher'],
        correctOptionIndex: 0,
      }
    ]
  },
  {
    id: 'st4_little_star',
    title: 'The Sparkling Star',
    titleHi: 'चमकता तारा',
    level: 4,
    wordCount: 44,
    difficulty: 'fluent',
    text: 'When night comes, a sparkling star appears high above the trees. It glows with gentle silver light. Vihaan looks out his bedroom window, makes a sweet wish, and sleeps peacefully under the calm night.',
    textHi: 'जब रात होती है, पेड़ों के ऊपर एक चमकता तारा दिखाई देता है। वह चांदी जैसी रोशनी बिखेरता है। विहान खिड़की से देखकर मीठी इच्छा मांगता है और सो जाता है।',
    sentences: [
      'When night comes, a sparkling star appears high above the trees.',
      'It glows with gentle silver light.',
      'Vihaan looks out his bedroom window, makes a sweet wish, and sleeps peacefully under the calm night.'
    ],
    comprehensionQuestions: [
      {
        question: 'When does the sparkling star appear?',
        questionHi: 'चमकता तारा कब दिखाई देता है?',
        options: ['When night comes', 'In the morning', 'At noon'],
        correctOptionIndex: 0,
      }
    ]
  }
];

export function getReadLevelWords(stage?: 1 | 2 | 3 | 4): ReadWordItem[] {
  if (!stage) return LEVEL_1_SINGLE_WORDS;
  return LEVEL_1_SINGLE_WORDS.filter(w => w.stage === stage);
}
