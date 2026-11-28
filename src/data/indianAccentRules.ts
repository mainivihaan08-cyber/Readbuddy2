/**
 * Indian English Accent Rules & Speech Normalization
 *
 * Configurable rules for evaluating speech from Indian children (especially Hindi-medium learners)
 * with natural accent tolerance.
 *
 * Tolerates:
 * 1. v / w interchange (vine/wine, van/wan, very/wery)
 * 2. th as t / d (think/tink, this/dis, thin/tin, that/dat, three/tree)
 * 3. Short vs long vowels (pin/peen, sit/seat, ship/sheep, bit/beat)
 * 4. Rolled / tapped "r" (collapse double consonants 'rr' -> 'r')
 * 5. Short 'a' vs 'u' in CVC words (cat/cut, bat/but, hat/hut, cap/cup)
 */

import { isIndianAccentToleranceEnabled } from '../services/storage';

export { isIndianAccentToleranceEnabled };

/**
 * Built-in dictionary of common Indian English pairs for fast O(1) lookup
 */
export const INDIAN_ACCENT_PAIRS: Record<string, string[]> = {
  // v / w interchange
  vine: ['wine'],
  wine: ['vine'],
  van: ['wan'],
  wan: ['van'],
  very: ['wery'],
  wery: ['very'],
  vest: ['west'],
  west: ['vest'],
  vet: ['wet'],
  wet: ['vet'],
  vow: ['wow'],
  wow: ['vow'],
  village: ['willage'],
  willage: ['village'],
  voice: ['woice'],
  woice: ['voice'],
  water: ['vater'],
  vater: ['water'],

  // th -> t / d
  think: ['tink', 'thin', 'thingk'],
  tink: ['think'],
  this: ['dis', 'dhis'],
  dis: ['this'],
  that: ['dat', 'dhat'],
  dat: ['that'],
  thin: ['tin'],
  tin: ['thin'],
  three: ['tree', 'tri'],
  tree: ['three'],
  thick: ['tick'],
  tick: ['thick'],
  thumb: ['tumb'],
  tumb: ['thumb'],
  there: ['dere', 'dhere'],
  dere: ['there'],
  then: ['den', 'dhen'],
  den: ['then'],
  they: ['dey', 'dhey'],
  dey: ['they'],
  them: ['dem', 'dhem'],
  dem: ['them'],
  with: ['wid', 'wit'],
  wid: ['with'],
  bath: ['bat'],
  path: ['pat'],
  math: ['mat'],
  tooth: ['toot'],
  brother: ['broder'],
  mother: ['moder'],
  father: ['fader'],

  // Short vs Long Vowels (i vs ee/ea, u vs oo)
  pin: ['peen', 'pen'],
  peen: ['pin'],
  sit: ['seat'],
  seat: ['sit'],
  ship: ['sheep'],
  sheep: ['ship'],
  bit: ['beat'],
  beat: ['bit'],
  fit: ['feet'],
  feet: ['fit'],
  hit: ['heat'],
  heat: ['hit'],
  slip: ['sleep'],
  sleep: ['slip'],
  chip: ['cheap'],
  cheap: ['chip'],
  fill: ['feel'],
  feel: ['fill'],
  mill: ['meal'],
  meal: ['mill'],
  live: ['leave'],
  leave: ['live'],
  pull: ['pool'],
  pool: ['pull'],
  full: ['fool'],
  fool: ['full'],
  look: ['luke'],
  luke: ['look'],

  // 'a' vs 'u' in CVC words
  cat: ['cut'],
  cut: ['cat'],
  bat: ['but'],
  but: ['bat'],
  hat: ['hut'],
  hut: ['hat'],
  mat: ['mut', 'mutt'],
  mut: ['mat'],
  cap: ['cup'],
  cup: ['cap'],
  bag: ['bug'],
  bug: ['bag'],
  rag: ['rug'],
  rug: ['rag'],
  fan: ['fun'],
  fun: ['fan'],
  bad: ['bud'],
  bud: ['bad'],
  run: ['ran'],
  ran: ['run'],
  sun: ['san'],
  san: ['sun'],
  bus: ['bas'],
  bas: ['bus'],
  tub: ['tab'],
  tab: ['tub'],
  mud: ['mad'],
  mad: ['mud'],
  duck: ['dack'],
  dack: ['duck'],
  luck: ['lack'],
  lack: ['luck'],
};

/**
 * Normalizes a word applying Indian English phonological canonicalization:
 * - Maps 'w' to 'v'
 * - Canonicalizes 'th' in voiced words to 'd' and unvoiced to 't'
 * - Normalizes long vowels 'ee', 'ea', 'ie', 'ei' to 'i', and 'oo' to 'u'
 * - Collapses repeated letters (e.g. rolled/tapped 'rr' -> 'r', 'tt' -> 't')
 */
export function normalizeIndianAccent(word: string): string {
  if (!word) return '';
  let w = word
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?"'’]/g, '')
    .trim();

  if (!w) return '';

  // 1. Interchange of 'v' and 'w' -> canonical 'v'
  w = w.replace(/w/g, 'v');

  // 2. 'th' to 't' or 'd'
  // Detect voiced 'th' words (this, that, the, there, then, they, them, these, those, with, brother, mother, father)
  const isVoicedThWord =
    /^(this|that|the|these|those|there|then|they|them|their|theirs|themselves|with|brother|mother|father|feather|weather)/.test(w) ||
    /^(dis|dat|de|dese|dose|dere|den|dey|dem|deir|wid|broder|moder|fader)/.test(w);

  if (isVoicedThWord) {
    w = w.replace(/th/g, 'd');
  } else {
    // Unvoiced th: think -> tink, thin -> tin, three -> tree, tooth -> toot, bath -> bat
    w = w.replace(/th/g, 't');
  }

  // 3. Short vs long vowels:
  // 'ee', 'ea', 'ie', 'ei' -> 'i'
  w = w.replace(/ee|ea|ie|ei/g, 'i');
  // 'oo' -> 'u'
  w = w.replace(/oo/g, 'u');

  // 4. Repeated consonants (rolled/tapped r: 'rr' -> 'r', 'tt' -> 't', 'ck' -> 'k')
  w = w.replace(/ck/g, 'k');
  w = w.replace(/([a-z])\1+/g, '$1');

  return w;
}

/**
 * Checks whether an expected word and a spoken word match under Indian English accent tolerance.
 *
 * Checks:
 * 1. Exact match
 * 2. Canonical normalized form
 * 3. 'th' / 't' / 'd' interchangeable representation
 * 4. CVC 'a' vs 'u' vowel variations (cat/cut, bat/but)
 * 5. Explicit INDIAN_ACCENT_PAIRS dictionary
 */
export function matchesIndianAccent(
  expected: string,
  spoken: string,
  checkSetting: boolean = true
): boolean {
  if (checkSetting && !isIndianAccentToleranceEnabled()) {
    return false;
  }

  if (!expected || !spoken) return false;

  const expClean = expected.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()?"'’]/g, '').trim();
  const spkClean = spoken.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()?"'’]/g, '').trim();

  if (!expClean || !spkClean) return false;
  if (expClean === spkClean) return true;

  // 1. Direct Indian Accent Normalization check
  const expNorm = normalizeIndianAccent(expClean);
  const spkNorm = normalizeIndianAccent(spkClean);

  if (expNorm === spkNorm) return true;

  // 2. Both 't' and 'd' substitutions for 'th'
  const expAsT = expClean.replace(/w/g, 'v').replace(/th/g, 't').replace(/ee|ea|ie/g, 'i').replace(/oo/g, 'u').replace(/([a-z])\1+/g, '$1');
  const expAsD = expClean.replace(/w/g, 'v').replace(/th/g, 'd').replace(/ee|ea|ie/g, 'i').replace(/oo/g, 'u').replace(/([a-z])\1+/g, '$1');
  const spkAsT = spkClean.replace(/w/g, 'v').replace(/th/g, 't').replace(/ee|ea|ie/g, 'i').replace(/oo/g, 'u').replace(/([a-z])\1+/g, '$1');
  const spkAsD = spkClean.replace(/w/g, 'v').replace(/th/g, 'd').replace(/ee|ea|ie/g, 'i').replace(/oo/g, 'u').replace(/([a-z])\1+/g, '$1');

  if (expAsT === spkAsT || expAsD === spkAsD || expAsT === spkAsD || expAsD === spkAsT) {
    return true;
  }

  // 3. Short vowel 'a' vs 'u' in CVC words (cat/cut, bat/but, hat/hut, cap/cup, fan/fun, etc.)
  const expAU = expNorm.replace(/a/g, 'u');
  const spkAU = spkNorm.replace(/a/g, 'u');
  if (expAU.length <= 5 && expAU === spkAU) {
    return true;
  }

  // 4. Check explicit paired variants dictionary
  if (
    INDIAN_ACCENT_PAIRS[expClean]?.includes(spkClean) ||
    INDIAN_ACCENT_PAIRS[spkClean]?.includes(expClean) ||
    INDIAN_ACCENT_PAIRS[expNorm]?.includes(spkNorm) ||
    INDIAN_ACCENT_PAIRS[spkNorm]?.includes(expNorm)
  ) {
    return true;
  }

  return false;
}
