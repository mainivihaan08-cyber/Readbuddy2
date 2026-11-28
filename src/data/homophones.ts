/**
 * ReadBuddy - Built-in & Custom Homophones / Accepted Alias Map
 *
 * Used for beginner-friendly speech evaluation so valid Web Speech API
 * homophones and near-sounds (e.g. eye -> "i"/"aye", sun -> "son", pin -> "pen")
 * are accepted instead of frustrating young learners.
 *
 * To add more built-in aliases, simply add lowercase entries to BUILTIN_HOMOPHONES below:
 *   word: ['alias1', 'alias2', ...]
 */

const CUSTOM_ALIASES_STORAGE_KEY = 'readbuddy_custom_homophones_v1';

export const BUILTIN_HOMOPHONES: Record<string, string[]> = {
  // Explicitly requested core words & common beginner homophones
  eye: ['i', 'aye', 'ai', 'ay'],
  i: ['eye', 'aye'],
  sun: ['son'],
  son: ['sun'],
  no: ['know'],
  know: ['no'],
  to: ['two', 'too', '2'],
  two: ['to', 'too', '2'],
  too: ['to', 'two', '2'],
  red: ['read'],
  read: ['red'],
  see: ['sea', 'c'],
  sea: ['see', 'c'],
  be: ['bee', 'b'],
  bee: ['be', 'b'],
  by: ['buy', 'bye'],
  buy: ['by', 'bye'],
  bye: ['by', 'buy'],
  write: ['right', 'rite'],
  right: ['write', 'rite'],
  one: ['won', '1'],
  won: ['one', '1'],
  four: ['for', 'fore', '4'],
  for: ['four', 'fore', '4'],
  pin: ['pen', 'pinn'],

  // Additional common beginner 2-3 letter & Class 6-7 words
  ant: ['aunt'],
  aunt: ['ant'],
  are: ['r', 'our'],
  ate: ['eight', '8'],
  eight: ['ate', '8'],
  air: ['heir', 'err'],
  all: ['awl'],
  arc: ['ark'],
  arm: ['aam'],
  bad: ['bed'],
  bat: ['bet'],
  bet: ['bat'],
  bed: ['bad'],
  boy: ['buoy'],
  bus: ['bass'],
  cap: ['cab'],
  car: ['kar'],
  cat: ['kat', 'catt'],
  cow: ['kao'],
  cup: ['kap'],
  cut: ['kat'],
  day: ['dey'],
  dew: ['do', 'due'],
  die: ['dye'],
  dye: ['die'],
  dog: ['dawg', 'dok'],
  ear: ['ere', 'year'],
  eat: ['it'],
  egg: ['ek', 'ag'],
  fan: ['fen'],
  far: ['for'],
  few: ['phew'],
  flu: ['flew'],
  flew: ['flu'],
  fly: ['flai'],
  fun: ['phun'],
  fur: ['fir'],
  fir: ['fur'],
  hi: ['high'],
  high: ['hi'],
  him: ['hymn'],
  hymn: ['him'],
  hue: ['hew'],
  ice: ['eyes'],
  in: ['inn'],
  inn: ['in'],
  its: ["it's", 'it'],
  key: ['quay', 'ki'],
  kid: ['kidd'],
  lay: ['lei'],
  led: ['lead'],
  lie: ['lye'],
  lye: ['lie'],
  man: ['men'],
  men: ['man'],
  map: ['mapp'],
  mat: ['matt'],
  may: ['mei'],
  met: ['mat'],
  mix: ['micks'],
  new: ['knew', 'nu'],
  knew: ['new', 'nu'],
  not: ['knot'],
  knot: ['not'],
  now: ['nao'],
  oar: ['or', 'ore'],
  or: ['oar', 'ore'],
  ore: ['oar', 'or'],
  oat: ['ought'],
  off: ['of'],
  oh: ['owe', 'o'],
  owe: ['oh', 'o'],
  oil: ['oyle'],
  our: ['hour'],
  hour: ['our'],
  out: ['owt'],
  owl: ['oul'],
  own: ['oan'],
  pan: ['pen'],
  pea: ['p', 'pee'],
  pee: ['pea', 'p'],
  pie: ['pi', 'py'],
  pi: ['pie'],
  pot: ['pott'],
  ran: ['run'],
  run: ['ran'],
  rat: ['ratt'],
  raw: ['roar'],
  row: ['roe'],
  sad: ['said'],
  say: ['sae'],
  sew: ['so', 'sow'],
  so: ['sew', 'sow'],
  sow: ['so', 'sew'],
  she: ['shi'],
  shy: ['shai'],
  sir: ['sur'],
  sit: ['set'],
  six: ['6', 'sicks'],
  sky: ['skai'],
  sum: ['some'],
  some: ['sum'],
  tea: ['t', 'tee'],
  tee: ['tea', 't'],
  ten: ['10'],
  the: ['thee', 'da'],
  toe: ['tow'],
  tow: ['toe'],
  top: ['topp'],
  toy: ['toi'],
  try: ['tri'],
  use: ['ewes', 'yews'],
  van: ['ven'],
  way: ['weigh', 'whey'],
  weigh: ['way'],
  we: ['wee'],
  wee: ['we'],
  who: ['hoo'],
  why: ['y'],
  win: ['wen'],
  you: ['u', 'ewe'],
  zoo: ['zu'],

  // Longer common homophones
  blue: ['blew'],
  blew: ['blue'],
  here: ['hear'],
  hear: ['here'],
  there: ['their', "they're", 'theyre'],
  their: ['there', "they're", 'theyre'],
  meet: ['meat'],
  meat: ['meet'],
  flower: ['flour'],
  flour: ['flower'],
  pair: ['pear', 'pare'],
  pear: ['pair', 'pare'],
  sail: ['sale'],
  sale: ['sail'],
  tail: ['tale'],
  tale: ['tail'],
  week: ['weak'],
  weak: ['week'],
  wood: ['would'],
  would: ['wood'],
  wait: ['weight'],
  weight: ['wait'],
  peace: ['piece'],
  piece: ['peace'],
  night: ['knight'],
  knight: ['night'],
  wear: ['where'],
  where: ['wear'],
  mail: ['male'],
  male: ['mail'],
  rain: ['reign', 'rein'],
  dear: ['deer'],
  deer: ['dear'],
  bear: ['bare'],
  bare: ['bear'],
  hair: ['hare'],
  hare: ['hair'],
  made: ['maid'],
  maid: ['made'],
  break: ['brake'],
  brake: ['break'],
};

function normalizeAliasToken(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?"'’।]/g, '')
    .trim();
}

export function getCustomHomophones(): Record<string, string[]> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CUSTOM_ALIASES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const cleaned: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const key = normalizeAliasToken(k);
      if (!key || !Array.isArray(v)) continue;
      const list = Array.from(
        new Set(v.map((item) => normalizeAliasToken(String(item))).filter((x) => x && x !== key))
      );
      if (list.length > 0) cleaned[key] = list;
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function addCustomAlias(expectedWord: string, aliasWord: string): Record<string, string[]> {
  const key = normalizeAliasToken(expectedWord);
  const alias = normalizeAliasToken(aliasWord);
  const current = getCustomHomophones();
  if (!key || !alias || key === alias) return current;

  const existing = current[key] || [];
  if (!existing.includes(alias)) {
    current[key] = [...existing, alias];
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_ALIASES_STORAGE_KEY, JSON.stringify(current));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('readbuddy_aliases_updated'));
    }
  } catch {
    // ignore storage errors
  }

  return current;
}

export function getAliasesForWord(word: string): string[] {
  const key = normalizeAliasToken(word);
  if (!key) return [];
  const builtin = BUILTIN_HOMOPHONES[key] || [];
  const custom = getCustomHomophones()[key] || [];
  return Array.from(new Set([...builtin, ...custom].map(normalizeAliasToken).filter(Boolean)));
}

export function isHomophoneOrAliasMatch(expected: string, spoken: string): boolean {
  const cleanExp = normalizeAliasToken(expected);
  const cleanSpk = normalizeAliasToken(spoken);
  if (!cleanExp || !cleanSpk) return false;
  if (cleanExp === cleanSpk) return true;
  const aliases = getAliasesForWord(cleanExp);
  return aliases.includes(cleanSpk);
}
