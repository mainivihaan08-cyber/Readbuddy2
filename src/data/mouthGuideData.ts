export type MouthGuideCategory =
  | 'lip'
  | 'teeth_lip'
  | 'tongue_teeth'
  | 'tongue_tip'
  | 'hissing'
  | 'back_tongue'
  | 'r_sound'
  | 'vowels';

export type LipShapeType =
  | 'closed_press'
  | 'rounded_tight'
  | 'teeth_on_lip'
  | 'teeth_parted_tongue'
  | 'neutral_parted'
  | 'smile_narrow'
  | 'rounded_push'
  | 'open_wide'
  | 'wide_mid'
  | 'smile_high'
  | 'round_open'
  | 'relaxed_open';

export type TonguePositionType =
  | 'flat_rest'
  | 'back_slight_up_w'
  | 'between_teeth'
  | 'tip_behind_top_teeth'
  | 'tip_near_ridge_groove'
  | 'blade_raised_palate'
  | 'back_raised'
  | 'curled_back_r'
  | 'low_flat_a'
  | 'mid_front_e'
  | 'high_front_i'
  | 'low_back_o'
  | 'mid_relaxed_u';

export type AirFlowType =
  | 'puff'
  | 'gentle_voice_puff'
  | 'nasal'
  | 'stream'
  | 'voiced_stream'
  | 'vowel_open';

export interface MouthGuideStepTip {
  en: string;
  hi: string;
}

export interface MouthGuideSound {
  id: string;
  label: string;
  ipa: string;
  category: MouthGuideCategory;
  categoryLabelEn: string;
  categoryLabelHi: string;
  exampleWords: string[];
  ttsSoundText: string;
  voiced: boolean;
  voicedNote?: {
    en: string;
    hi: string;
  };
  lipShape: LipShapeType;
  tonguePos: TonguePositionType;
  airFlow: AirFlowType;
  steps: {
    step1Lips: MouthGuideStepTip;
    step2Tongue: MouthGuideStepTip;
    step3AirVoice: MouthGuideStepTip;
  };
}

export const MOUTH_GUIDE_CATEGORIES: Array<{
  id: MouthGuideCategory;
  titleEn: string;
  titleHi: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
}> = [
  {
    id: 'lip',
    titleEn: 'Lip Sounds',
    titleHi: 'होंठों वाली ध्वनियाँ',
    accentBg: 'bg-indigo-50',
    accentText: 'text-indigo-800',
    accentBorder: 'border-indigo-200',
  },
  {
    id: 'teeth_lip',
    titleEn: 'Teeth-Lip Sounds',
    titleHi: 'दाँत और होंठ की ध्वनियाँ',
    accentBg: 'bg-cyan-50',
    accentText: 'text-cyan-800',
    accentBorder: 'border-cyan-200',
  },
  {
    id: 'tongue_teeth',
    titleEn: 'Tongue-Teeth Sound',
    titleHi: 'जीभ और दाँत की ध्वनि',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-800',
    accentBorder: 'border-amber-200',
  },
  {
    id: 'tongue_tip',
    titleEn: 'Tongue-Tip Sounds',
    titleHi: 'जीभ की नोक वाली ध्वनियाँ',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-800',
    accentBorder: 'border-emerald-200',
  },
  {
    id: 'hissing',
    titleEn: 'Hissing Sounds',
    titleHi: 'हवा और सीटी जैसी ध्वनियाँ',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-800',
    accentBorder: 'border-sky-200',
  },
  {
    id: 'back_tongue',
    titleEn: 'Back-of-Tongue Sounds',
    titleHi: 'गले के पास जीभ की ध्वनियाँ',
    accentBg: 'bg-violet-50',
    accentText: 'text-violet-800',
    accentBorder: 'border-violet-200',
  },
  {
    id: 'r_sound',
    titleEn: 'R Sound',
    titleHi: 'R (र) की ध्वनि',
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-800',
    accentBorder: 'border-rose-200',
  },
  {
    id: 'vowels',
    titleEn: 'Vowels',
    titleHi: 'स्वर (Vowels)',
    accentBg: 'bg-teal-50',
    accentText: 'text-teal-800',
    accentBorder: 'border-teal-200',
  },
];

export const MOUTH_GUIDE_SOUNDS: MouthGuideSound[] = [
  // 1. LIP SOUNDS: P, B, M, W
  {
    id: 'P',
    label: 'P',
    ipa: '/p/',
    category: 'lip',
    categoryLabelEn: 'Lip Sound',
    categoryLabelHi: 'होंठों की ध्वनि',
    exampleWords: ['pen', 'pig', 'cup'],
    ttsSoundText: 'puh, pen',
    voiced: false,
    lipShape: 'closed_press',
    tonguePos: 'flat_rest',
    airFlow: 'puff',
    steps: {
      step1Lips: {
        en: 'Press both lips gently together, then pop them open.',
        hi: 'Dono honthon ko halka sa band karke ekdum kholo.',
      },
      step2Tongue: {
        en: 'Keep your tongue flat and relaxed at the bottom.',
        hi: 'Jeebh ko neeche aaram se seedha rakho.',
      },
      step3AirVoice: {
        en: 'Push a quick puff of air out. Throat stays quiet (no buzz).',
        hi: 'Bahar hawa ka chhota jhonka nikalo. Gale mein awaz (buzz) nahi hogi.',
      },
    },
  },
  {
    id: 'B',
    label: 'B',
    ipa: '/b/',
    category: 'lip',
    categoryLabelEn: 'Lip Sound',
    categoryLabelHi: 'होंठों की ध्वनि',
    exampleWords: ['bat', 'big', 'bus'],
    ttsSoundText: 'buh, bat',
    voiced: true,
    lipShape: 'closed_press',
    tonguePos: 'flat_rest',
    airFlow: 'gentle_voice_puff',
    steps: {
      step1Lips: {
        en: 'Press both lips together, then bounce them open.',
        hi: 'Dono honthon ko milakar phir kholo.',
      },
      step2Tongue: {
        en: 'Keep your tongue flat and relaxed inside your mouth.',
        hi: 'Jeebh ko munh ke andar neeche seedha rakho.',
      },
      step3AirVoice: {
        en: 'Turn ON your throat voice buzz as your lips pop open.',
        hi: 'Honth kholte waqt gale se awaz (buzz) nikalo.',
      },
    },
  },
  {
    id: 'M',
    label: 'M',
    ipa: '/m/',
    category: 'lip',
    categoryLabelEn: 'Lip Sound',
    categoryLabelHi: 'होंठों की ध्वनि',
    exampleWords: ['mat', 'moon', 'jam'],
    ttsSoundText: 'mmm, mat',
    voiced: true,
    lipShape: 'closed_press',
    tonguePos: 'flat_rest',
    airFlow: 'nasal',
    steps: {
      step1Lips: {
        en: 'Close both lips gently and keep them closed while humming.',
        hi: 'Dono honthon ko aaram se band hi rakho.',
      },
      step2Tongue: {
        en: 'Keep your tongue relaxed and flat on the floor of the mouth.',
        hi: 'Jeebh ko neeche bilkul aaram se rakho.',
      },
      step3AirVoice: {
        en: 'Hum with throat buzz and let air flow softly out through your nose!',
        hi: 'Gale se "mmm" buzz karo aur hawa naak se bahar aane do.',
      },
    },
  },
  {
    id: 'W',
    label: 'W',
    ipa: '/w/',
    category: 'lip',
    categoryLabelEn: 'Lip Sound',
    categoryLabelHi: 'होंठों की ध्वनि',
    exampleWords: ['water', 'win', 'web'],
    ttsSoundText: 'wuh, water',
    voiced: true,
    lipShape: 'rounded_tight',
    tonguePos: 'back_slight_up_w',
    airFlow: 'voiced_stream',
    steps: {
      step1Lips: {
        en: 'Make a small tight "O" circle with your lips, like blowing a candle.',
        hi: 'Honthon ko gol chhota "O" banao, jaise mombatti bujha rahe ho.',
      },
      step2Tongue: {
        en: 'Keep tongue tip down and lift the back slightly.',
        hi: 'Jeebh ki nok neeche rakho aur pichhla hissa halka upar rakho.',
      },
      step3AirVoice: {
        en: 'Buzz your throat softly and glide open into the next vowel.',
        hi: 'Gale se awaz (buzz) nikalkar honth kholo.',
      },
    },
  },

  // 2. TEETH-LIP SOUNDS: F, V
  {
    id: 'F',
    label: 'F',
    ipa: '/f/',
    category: 'teeth_lip',
    categoryLabelEn: 'Teeth-Lip Sound',
    categoryLabelHi: 'दाँत-होंठ ध्वनि',
    exampleWords: ['fish', 'fan', 'leaf'],
    ttsSoundText: 'fff, fish',
    voiced: false,
    lipShape: 'teeth_on_lip',
    tonguePos: 'flat_rest',
    airFlow: 'stream',
    steps: {
      step1Lips: {
        en: 'Touch your top front teeth gently onto your bottom lip.',
        hi: 'Upar ke daanton ko neeche ke honth par halka sa rakho.',
      },
      step2Tongue: {
        en: 'Keep your tongue resting flat inside, away from teeth.',
        hi: 'Jeebh ko andar neeche hi rehne do.',
      },
      step3AirVoice: {
        en: 'Blow steady air out softly. No throat buzz!',
        hi: 'Dheere se hawa bahar phoonko. Gale mein buzz nahi hoga.',
      },
    },
  },
  {
    id: 'V',
    label: 'V',
    ipa: '/v/',
    category: 'teeth_lip',
    categoryLabelEn: 'Teeth-Lip Sound',
    categoryLabelHi: 'दाँत-होंठ ध्वनि',
    exampleWords: ['van', 'vine', 'five'],
    ttsSoundText: 'vvv, van',
    voiced: true,
    lipShape: 'teeth_on_lip',
    tonguePos: 'flat_rest',
    airFlow: 'voiced_stream',
    steps: {
      step1Lips: {
        en: 'Place your top front teeth gently on your bottom lip (just like F).',
        hi: 'Upar ke daant neeche ke honth par halka sa rakho (F ki tarah).',
      },
      step2Tongue: {
        en: 'Keep your tongue flat and relaxed at the bottom.',
        hi: 'Jeebh ko neeche aaram se rakho.',
      },
      step3AirVoice: {
        en: 'Turn ON throat buzz! Feel your bottom lip tickle with air + voice.',
        hi: 'Gale se awaz (buzz) nikalo! Neeche ke honth par halka kampan mehsoos hoga.',
      },
    },
  },

  // 3. TONGUE-TEETH SOUND: TH
  {
    id: 'TH',
    label: 'TH',
    ipa: '/θ / ð/',
    category: 'tongue_teeth',
    categoryLabelEn: 'Tongue-Teeth Sound',
    categoryLabelHi: 'जीभ-दाँत ध्वनि',
    exampleWords: ['think', 'this', 'three'],
    ttsSoundText: 'th, think, this',
    voiced: true,
    voicedNote: {
      en: 'Quiet air for "think", throat buzz for "this".',
      hi: '"think" mein sirf hawa, "this" mein gale mein buzz.',
    },
    lipShape: 'teeth_parted_tongue',
    tonguePos: 'between_teeth',
    airFlow: 'stream',
    steps: {
      step1Lips: {
        en: 'Keep your lips slightly open and relaxed.',
        hi: 'Honthon ko thoda sa khula aur dheela rakho.',
      },
      step2Tongue: {
        en: 'Peek the tip of your tongue gently right between your top and bottom teeth.',
        hi: 'Jeebh ki nok ko upar aur neeche ke daanton ke beech halka bahar nikalo.',
      },
      step3AirVoice: {
        en: 'Blow soft air over your tongue ("think": quiet air, "this": throat buzz).',
        hi: 'Jeebh ke upar se hawa nikalo ("think": bina buzz, "this": gale mein buzz).',
      },
    },
  },

  // 4. TONGUE-TIP SOUNDS: T, D, N, L
  {
    id: 'T',
    label: 'T',
    ipa: '/t/',
    category: 'tongue_tip',
    categoryLabelEn: 'Tongue-Tip Sound',
    categoryLabelHi: 'जीभ की नोक ध्वनि',
    exampleWords: ['top', 'ten', 'cat'],
    ttsSoundText: 'tuh, top',
    voiced: false,
    lipShape: 'neutral_parted',
    tonguePos: 'tip_behind_top_teeth',
    airFlow: 'puff',
    steps: {
      step1Lips: {
        en: 'Open your lips slightly and keep them relaxed.',
        hi: 'Honthon ko halka sa khula rakho.',
      },
      step2Tongue: {
        en: 'Tap your tongue tip on the bumpy ridge right behind your top teeth.',
        hi: 'Jeebh ki nok upar ke daanton ke peeche chhat par lagakar chhodo.',
      },
      step3AirVoice: {
        en: 'Release a crisp puff of air. Throat stays quiet (no buzz).',
        hi: 'Hawa ka tez chhota jhonka nikalo. Gale mein buzz nahi hoga.',
      },
    },
  },
  {
    id: 'D',
    label: 'D',
    ipa: '/d/',
    category: 'tongue_tip',
    categoryLabelEn: 'Tongue-Tip Sound',
    categoryLabelHi: 'जीभ की नोक ध्वनि',
    exampleWords: ['dog', 'dish', 'bed'],
    ttsSoundText: 'duh, dog',
    voiced: true,
    lipShape: 'neutral_parted',
    tonguePos: 'tip_behind_top_teeth',
    airFlow: 'gentle_voice_puff',
    steps: {
      step1Lips: {
        en: 'Part your lips slightly and keep your jaw relaxed.',
        hi: 'Honthon ko halka sa khula rakho.',
      },
      step2Tongue: {
        en: 'Put your tongue tip behind your top teeth, then tap it down.',
        hi: 'Jeebh ki nok upar ke daanton ke peeche rakho aur neeche girao.',
      },
      step3AirVoice: {
        en: 'Turn ON your throat voice buzz as your tongue taps down.',
        hi: 'Jeebh neeche late waqt gale se awaz (buzz) nikalo.',
      },
    },
  },
  {
    id: 'N',
    label: 'N',
    ipa: '/n/',
    category: 'tongue_tip',
    categoryLabelEn: 'Tongue-Tip Sound',
    categoryLabelHi: 'जीभ की नोक ध्वनि',
    exampleWords: ['net', 'sun', 'pen'],
    ttsSoundText: 'nnn, net',
    voiced: true,
    lipShape: 'neutral_parted',
    tonguePos: 'tip_behind_top_teeth',
    airFlow: 'nasal',
    steps: {
      step1Lips: {
        en: 'Keep your lips gently open in a relaxed position.',
        hi: 'Honthon ko thoda sa khula aur aaram se rakho.',
      },
      step2Tongue: {
        en: 'Press your tongue tip firmly behind your top teeth (keep it there).',
        hi: 'Jeebh ki nok upar ke daanton ke peeche chhat par lagaye rakho.',
      },
      step3AirVoice: {
        en: 'Hum with throat buzz and send the air smoothly out through your nose!',
        hi: 'Gale mein buzz karo aur hawa naak se bahar aane do.',
      },
    },
  },
  {
    id: 'L',
    label: 'L',
    ipa: '/l/',
    category: 'tongue_tip',
    categoryLabelEn: 'Tongue-Tip Sound',
    categoryLabelHi: 'जीभ की नोक ध्वनि',
    exampleWords: ['lip', 'lamp', 'ball'],
    ttsSoundText: 'lll, lip',
    voiced: true,
    lipShape: 'neutral_parted',
    tonguePos: 'tip_behind_top_teeth',
    airFlow: 'voiced_stream',
    steps: {
      step1Lips: {
        en: 'Open your lips gently without rounding them.',
        hi: 'Honthon ko bina gol kiye halka khula rakho.',
      },
      step2Tongue: {
        en: 'Put your tongue tip right behind your top front teeth.',
        hi: 'Jeebh ki nok upar ke daanton ke peeche rakho.',
      },
      step3AirVoice: {
        en: 'Buzz your throat and let voiced air flow around the sides of your tongue.',
        hi: 'Gale se awaz (buzz) nikalo aur hawa jeebh ke kinaron se bahar aane do.',
      },
    },
  },

  // 5. HISSING SOUNDS: S, Z, SH, CH, J
  {
    id: 'S',
    label: 'S',
    ipa: '/s/',
    category: 'hissing',
    categoryLabelEn: 'Hissing Sound',
    categoryLabelHi: 'सीटी जैसी ध्वनि',
    exampleWords: ['sun', 'sit', 'bus'],
    ttsSoundText: 'sss, sun',
    voiced: false,
    lipShape: 'smile_narrow',
    tonguePos: 'tip_near_ridge_groove',
    airFlow: 'stream',
    steps: {
      step1Lips: {
        en: 'Pull lip corners back in a gentle smile; keep teeth close together.',
        hi: 'Honthon ko halki muskaan mein rakho; daant paas-paas honge.',
      },
      step2Tongue: {
        en: 'Lift tongue tip close behind top teeth, leaving a tiny air gap.',
        hi: 'Jeebh ki nok upar ke daanton ke peeche paas lao, thodi jagah chhodo.',
      },
      step3AirVoice: {
        en: 'Blow a thin hissing "sss" air stream. Throat stays quiet (no buzz).',
        hi: 'Patli "sss" hawa nikalo. Gale mein buzz nahi hoga.',
      },
    },
  },
  {
    id: 'Z',
    label: 'Z',
    ipa: '/z/',
    category: 'hissing',
    categoryLabelEn: 'Hissing Sound',
    categoryLabelHi: 'गूंजती ध्वनि',
    exampleWords: ['zoo', 'zip', 'buzz'],
    ttsSoundText: 'zzz, zoo',
    voiced: true,
    lipShape: 'smile_narrow',
    tonguePos: 'tip_near_ridge_groove',
    airFlow: 'voiced_stream',
    steps: {
      step1Lips: {
        en: 'Smile slightly with teeth close together (just like S).',
        hi: 'Halki muskaan mein honth rakho aur daant paas rakho (S ki tarah).',
      },
      step2Tongue: {
        en: 'Keep tongue tip close behind your top teeth with a tiny air channel.',
        hi: 'Jeebh ki nok upar ke daanton ke peeche halka sa upar rakho.',
      },
      step3AirVoice: {
        en: 'Turn ON throat buzz like a buzzing bee "zzz"!',
        hi: 'Madhumakkhi ki tarah gale mein "zzz" buzz chalu karo!',
      },
    },
  },
  {
    id: 'SH',
    label: 'SH',
    ipa: '/ʃ/',
    category: 'hissing',
    categoryLabelEn: 'Hissing Sound',
    categoryLabelHi: 'हवा वाली ध्वनि',
    exampleWords: ['ship', 'shop', 'fish'],
    ttsSoundText: 'shh, ship',
    voiced: false,
    lipShape: 'rounded_push',
    tonguePos: 'blade_raised_palate',
    airFlow: 'stream',
    steps: {
      step1Lips: {
        en: 'Push both lips forward into a soft rounded shape (like saying "shh!").',
        hi: 'Dono honthon ko aage gol karke nikalo (jaise "shh!" bolte hain).',
      },
      step2Tongue: {
        en: 'Pull tongue slightly back and lift its middle toward the roof.',
        hi: 'Jeebh ko thoda peeche karke beech ka hissa upar chhat ki taraf uthao.',
      },
      step3AirVoice: {
        en: 'Blow a soft wide rush of air "shhh". No throat buzz!',
        hi: 'Mulayam aur chaudi hawa "shhh" bahar nikalo. Gale mein buzz nahi.',
      },
    },
  },
  {
    id: 'CH',
    label: 'CH',
    ipa: '/tʃ/',
    category: 'hissing',
    categoryLabelEn: 'Hissing Sound',
    categoryLabelHi: 'छुक-छुक ध्वनि',
    exampleWords: ['chair', 'chip', 'watch'],
    ttsSoundText: 'chuh, chair',
    voiced: false,
    lipShape: 'rounded_push',
    tonguePos: 'blade_raised_palate',
    airFlow: 'puff',
    steps: {
      step1Lips: {
        en: 'Push your lips forward gently like a little trumpet.',
        hi: 'Honthon ko aage ki taraf gol karke nikalo.',
      },
      step2Tongue: {
        en: 'Press the front/middle of your tongue against the roof, then snap it down.',
        hi: 'Jeebh ko upar chhat par lagakar ekdum neeche chhodo.',
      },
      step3AirVoice: {
        en: 'Push a sharp train-like "ch" air burst out. Throat stays quiet!',
        hi: 'Rail ke engine ki tarah "ch" hawa ka jhonka nikalo. Gale mein buzz nahi.',
      },
    },
  },
  {
    id: 'J',
    label: 'J',
    ipa: '/dʒ/',
    category: 'hissing',
    categoryLabelEn: 'Hissing Sound',
    categoryLabelHi: 'गूंजती ध्वनि',
    exampleWords: ['jam', 'jump', 'jet'],
    ttsSoundText: 'juh, jam',
    voiced: true,
    lipShape: 'rounded_push',
    tonguePos: 'blade_raised_palate',
    airFlow: 'gentle_voice_puff',
    steps: {
      step1Lips: {
        en: 'Push both lips forward slightly into a soft round shape.',
        hi: 'Dono honthon ko halka aage gol karo.',
      },
      step2Tongue: {
        en: 'Touch the roof of your mouth with your tongue blade, then drop it.',
        hi: 'Jeebh ko upar chhat par chhukar neeche chhodo.',
      },
      step3AirVoice: {
        en: 'Turn ON throat voice buzz as the air pops out.',
        hi: 'Hawa chhodte waqt gale se "j" ki awaz (buzz) nikalo.',
      },
    },
  },

  // 6. BACK-OF-TONGUE SOUNDS: K, G
  {
    id: 'K',
    label: 'K',
    ipa: '/k/',
    category: 'back_tongue',
    categoryLabelEn: 'Back-of-Tongue Sound',
    categoryLabelHi: 'गले के पास की ध्वनि',
    exampleWords: ['kite', 'cat', 'book'],
    ttsSoundText: 'kuh, kite',
    voiced: false,
    lipShape: 'neutral_parted',
    tonguePos: 'back_raised',
    airFlow: 'puff',
    steps: {
      step1Lips: {
        en: 'Keep lips relaxed and slightly apart.',
        hi: 'Honthon ko aaram se halka khula rakho.',
      },
      step2Tongue: {
        en: 'Lift the BACK of your tongue up to touch the soft back roof, then drop it.',
        hi: 'Jeebh ka PICHHLA hissa upar pichhli chhat par lagakar chhodo (nok neeche rahegi).',
      },
      step3AirVoice: {
        en: 'Pop a crisp burst of air from the back. No throat buzz!',
        hi: 'Pichhle hisse se hawa ka chhota jhonka nikalo. Gale mein buzz nahi hoga.',
      },
    },
  },
  {
    id: 'G',
    label: 'G',
    ipa: '/g/',
    category: 'back_tongue',
    categoryLabelEn: 'Back-of-Tongue Sound',
    categoryLabelHi: 'गले के पास की ध्वनि',
    exampleWords: ['goat', 'girl', 'bag'],
    ttsSoundText: 'guh, goat',
    voiced: true,
    lipShape: 'neutral_parted',
    tonguePos: 'back_raised',
    airFlow: 'gentle_voice_puff',
    steps: {
      step1Lips: {
        en: 'Keep lips relaxed and slightly open.',
        hi: 'Honthon ko halka khula aur dheela rakho.',
      },
      step2Tongue: {
        en: 'Lift the BACK of your tongue to the soft back roof (same spot as K).',
        hi: 'Jeebh ka PICHHLA hissa upar pichhli chhat par lagao (K ki tarah).',
      },
      step3AirVoice: {
        en: 'Turn ON your throat voice buzz as the back of the tongue drops.',
        hi: 'Jeebh chhodte waqt gale se "g" ki awaz (buzz) nikalo.',
      },
    },
  },

  // 7. R SOUND
  {
    id: 'R',
    label: 'R',
    ipa: '/r/',
    category: 'r_sound',
    categoryLabelEn: 'R Sound',
    categoryLabelHi: 'R (र) की ध्वनि',
    exampleWords: ['red', 'rabbit', 'car'],
    ttsSoundText: 'rrr, red, rabbit',
    voiced: true,
    lipShape: 'rounded_push',
    tonguePos: 'curled_back_r',
    airFlow: 'voiced_stream',
    steps: {
      step1Lips: {
        en: 'Round your lips slightly forward (like getting ready to smile + whistle).',
        hi: 'Honthon ko halka sa aage gol karo.',
      },
      step2Tongue: {
        en: 'Curl your tongue tip up and slightly back — do NOT touch the roof!',
        hi: 'Jeebh ki nok ko halka upar aur peeche modo — chhat ko chhoona mat!',
      },
      step3AirVoice: {
        en: 'Turn ON strong smooth throat buzz so the "rrr" voice rings out clearly.',
        hi: 'Gale se saaf aur lagatar "rrr" awaz (buzz) nikalo.',
      },
    },
  },

  // 8. VOWELS: A, E, I, O, U
  {
    id: 'A',
    label: 'A',
    ipa: '/æ / aː/',
    category: 'vowels',
    categoryLabelEn: 'Vowel Sound',
    categoryLabelHi: 'स्वर ध्वनि',
    exampleWords: ['apple', 'ant', 'cat'],
    ttsSoundText: 'ah, apple',
    voiced: true,
    lipShape: 'open_wide',
    tonguePos: 'low_flat_a',
    airFlow: 'vowel_open',
    steps: {
      step1Lips: {
        en: 'Drop your jaw and open your mouth nice and wide.',
        hi: 'Apna jabda neeche karke munh achhe se bada kholo.',
      },
      step2Tongue: {
        en: 'Keep your tongue low and flat at the bottom of your mouth.',
        hi: 'Jeebh ko bilkul neeche aur seedha rakho.',
      },
      step3AirVoice: {
        en: 'Let a bright open voice buzz smoothly from your throat.',
        hi: 'Gale se khulkar saaf awaz (buzz) nikalo.',
      },
    },
  },
  {
    id: 'E',
    label: 'E',
    ipa: '/e/',
    category: 'vowels',
    categoryLabelEn: 'Vowel Sound',
    categoryLabelHi: 'स्वर ध्वनि',
    exampleWords: ['egg', 'pen', 'red'],
    ttsSoundText: 'eh, egg',
    voiced: true,
    lipShape: 'wide_mid',
    tonguePos: 'mid_front_e',
    airFlow: 'vowel_open',
    steps: {
      step1Lips: {
        en: 'Open your mouth halfway with a gentle relaxed smile.',
        hi: 'Halki muskaan ke saath munh aadha kholo.',
      },
      step2Tongue: {
        en: 'Keep tongue tip behind bottom teeth and lift the middle slightly.',
        hi: 'Jeebh ki nok neeche ke daanton ke peeche rakho aur beech hissa halka upar.',
      },
      step3AirVoice: {
        en: 'Let a short, clear voiced "eh" sound flow smoothly.',
        hi: 'Gale se chhoti aur saaf "eh" awaz (buzz) nikalo.',
      },
    },
  },
  {
    id: 'I',
    label: 'I',
    ipa: '/ɪ / iː/',
    category: 'vowels',
    categoryLabelEn: 'Vowel Sound',
    categoryLabelHi: 'स्वर ध्वनि',
    exampleWords: ['ink', 'pin', 'sit'],
    ttsSoundText: 'ih, ink',
    voiced: true,
    lipShape: 'smile_high',
    tonguePos: 'high_front_i',
    airFlow: 'vowel_open',
    steps: {
      step1Lips: {
        en: 'Stretch your lips gently sideways into a small smile.',
        hi: 'Honthon ko halki si muskaan mein side ki taraf kholo.',
      },
      step2Tongue: {
        en: 'Lift the front-middle of your tongue high toward the roof (without touching).',
        hi: 'Jeebh ke aage-beech ke hisse ko upar chhat ke paas uthao.',
      },
      step3AirVoice: {
        en: 'Buzz your throat softly with a crisp "ih" / "ee" voice.',
        hi: 'Gale se saaf "ih" awaz (buzz) nikalo.',
      },
    },
  },
  {
    id: 'O',
    label: 'O',
    ipa: '/ɒ / oʊ/',
    category: 'vowels',
    categoryLabelEn: 'Vowel Sound',
    categoryLabelHi: 'स्वर ध्वनि',
    exampleWords: ['orange', 'pot', 'dog'],
    ttsSoundText: 'oh, orange',
    voiced: true,
    lipShape: 'round_open',
    tonguePos: 'low_back_o',
    airFlow: 'vowel_open',
    steps: {
      step1Lips: {
        en: 'Shape your lips into a clean open "O" circle.',
        hi: 'Honthon ko gol "O" aakar mein kholo.',
      },
      step2Tongue: {
        en: 'Keep your tongue low and pulled slightly back.',
        hi: 'Jeebh ko neeche aur thoda peeche rakho.',
      },
      step3AirVoice: {
        en: 'Sing a warm, round voiced sound straight from your throat.',
        hi: 'Gale se gol aur saaf "O" awaz (buzz) nikalo.',
      },
    },
  },
  {
    id: 'U',
    label: 'U',
    ipa: '/ʌ/',
    category: 'vowels',
    categoryLabelEn: 'Vowel Sound',
    categoryLabelHi: 'स्वर ध्वनि',
    exampleWords: ['umbrella', 'sun', 'cup'],
    ttsSoundText: 'uh, umbrella',
    voiced: true,
    lipShape: 'relaxed_open',
    tonguePos: 'mid_relaxed_u',
    airFlow: 'vowel_open',
    steps: {
      step1Lips: {
        en: 'Keep your lips natural, soft, and medium-open (no big smile, no circle).',
        hi: 'Honthon ko bilkul aaram se halka khula rakho.',
      },
      step2Tongue: {
        en: 'Rest your tongue relaxed right in the middle of your mouth.',
        hi: 'Jeebh ko munh ke bilkul beech mein aaram se rakho.',
      },
      step3AirVoice: {
        en: 'Let a quick, gentle "uh" voice come smoothly from your throat.',
        hi: 'Gale se aaram se chhoti "uh" awaz (buzz) nikalo.',
      },
    },
  },
];

export function getMouthGuideSoundById(soundId: string): MouthGuideSound {
  const norm = (soundId || '').trim().toUpperCase();
  return (
    MOUTH_GUIDE_SOUNDS.find((s) => s.id === norm) ||
    MOUTH_GUIDE_SOUNDS.find((s) => s.id === 'R') ||
    MOUTH_GUIDE_SOUNDS[0]
  );
}

/**
 * Given any missed/red word, identify its first difficult sound in the Mouth Guide
 * so "See how to say" opens directly on the most helpful sound for the child.
 */
export function detectFirstDifficultSound(word: string): string {
  const clean = (word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 'R';

  // Priority difficult sounds (if present anywhere early, prefer consonant/digraph challenges first)
  // Scan left-to-right for digraphs or tricky consonants first
  for (let i = 0; i < clean.length; i++) {
    const two = clean.slice(i, i + 2);
    if (two === 'sh') return 'SH';
    if (two === 'ch') return 'CH';
    if (two === 'th') return 'TH';
  }

  // Next scan left-to-right for common challenging articulation consonants
  const trickyConsonants = new Set(['r', 'v', 'z', 'j', 'l', 's', 'f', 'w']);
  for (let i = 0; i < clean.length; i++) {
    if (trickyConsonants.has(clean[i])) {
      return clean[i].toUpperCase();
    }
  }

  // Next scan left-to-right for remaining consonants (mapping c -> K/S)
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === 'c') {
      const next = clean[i + 1] || '';
      return next === 'e' || next === 'i' || next === 'y' ? 'S' : 'K';
    }
    if (['p', 'b', 'm', 't', 'd', 'n', 'k', 'g'].includes(ch)) {
      return ch.toUpperCase();
    }
  }

  // Finally check vowels
  for (let i = 0; i < clean.length; i++) {
    if (['a', 'e', 'i', 'o', 'u'].includes(clean[i])) {
      return clean[i].toUpperCase();
    }
  }

  return 'R';
}
