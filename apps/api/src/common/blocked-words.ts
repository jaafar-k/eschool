/**
 * School-safe blocked terms for user-generated text (comments, messages) (EN / AR / FR).
 * Matching uses normalized substring / word checks — see findBlockedWords().
 * Keep lists conservative (clear abuse / sexual content / insults); expand carefully.
 */

const EN = [
  // Sexual / explicit
  'porn',
  'porno',
  'xxx',
  'nude',
  'nudes',
  'naked',
  'sex',
  'sexy',
  'fuck',
  'fucker',
  'fucking',
  'shit',
  'bullshit',
  'asshole',
  'bastard',
  'bitch',
  'slut',
  'whore',
  'dick',
  'cock',
  'pussy',
  'penis',
  'vagina',
  'blowjob',
  'handjob',
  'cum',
  'jizz',
  // Hate / slurs (common English forms)
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'retard',
  'retarded',
  // Violence / threats
  'kill yourself',
  'kys',
  'rape',
  'rapist',
  // Drugs (school context)
  'cocaine',
  'heroin',
  'meth',
];

const FR = [
  // Insults / explicit
  'pute',
  'putain',
  'salope',
  'connard',
  'connasse',
  'enculé',
  'enculer',
  'merde',
  'bordel',
  'foutre',
  'bite',
  'couille',
  'couilles',
  'chatte',
  'nique',
  'niquer',
  'pd',
  'pédé',
  'tapette',
  'trou du cul',
  'fils de pute',
  'fdp',
  // Sexual
  'porno',
  'sexe',
  'viol',
  'violeur',
  // Threats
  'suicide toi',
  'va mourir',
];

const AR = [
  // Common Arabic insults / sexual (MSA + widespread dialect forms)
  'كس',
  'كسك',
  'زب',
  'زبي',
  'طيز',
  'شرموطة',
  'شرموطه',
  'قحبة',
  'قحبه',
  'عرص',
  'منيوك',
  'منيك',
  'نيك',
  'انيك',
  'خرا',
  'خراء',
  'يلعن',
  'الله يلعن',
  'ابن الكلب',
  'ابن الوسخة',
  'يا كلب',
  'يا حمار',
  'احا',
  'أحا',
  'فشخ',
  'متناك',
  'خنيث',
  'لواط',
  'سحاق',
  'اغتصاب',
  'اقتل نفسك',
];

/** Flattened unique list used at runtime. */
export const BLOCKED_WORDS: string[] = Array.from(
  new Set(
    [...EN, ...FR, ...AR]
      .map((w) => w.trim())
      .filter((w) => w.length > 0),
  ),
);

export type BlockedWordsByLang = {
  en: string[];
  fr: string[];
  ar: string[];
};

export function blockedWordsByLang(): BlockedWordsByLang {
  return { en: [...EN], fr: [...FR], ar: [...AR] };
}

/** Normalize for matching: casefold, strip combining marks, unify Arabic letters. */
export function normalizeForBlocklist(input: string): string {
  let s = input.normalize('NFKD');
  // Strip combining diacritics (Latin + Arabic harakat)
  s = s.replace(/\p{M}+/gu, '');
  s = s.toLowerCase();
  // Tatweel / punctuation noise
  s = s.replace(/[\u0640]/g, '');
  s = s.replace(/[._\-–—*•·]+/g, ' ');
  // Arabic letter variants → common forms
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
  // Collapse whitespace
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/**
 * Returns matched blocked terms found in text (normalized).
 * Multi-word phrases matched as substrings; single tokens prefer word boundaries
 * for Latin scripts, substring for Arabic (no reliable \b).
 */
export function findBlockedWords(text: string): string[] {
  const normalized = normalizeForBlocklist(text);
  if (!normalized) return [];
  const hits: string[] = [];
  for (const raw of BLOCKED_WORDS) {
    const term = normalizeForBlocklist(raw);
    if (!term) continue;
    const isArabic = /[\u0600-\u06FF]/.test(term);
    const isPhrase = term.includes(' ');
    let matched = false;
    if (isPhrase || isArabic) {
      matched = normalized.includes(term);
    } else {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      matched = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u').test(
        normalized,
      );
    }
    if (matched) hits.push(raw);
  }
  return hits;
}
