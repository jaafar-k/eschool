/**
 * School-safe blocked terms for user-generated text (comments, messages) (EN / AR / FR).
 * Matching uses normalized substring / word checks - see findBlockedWords().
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

export type BlockedLang = 'en' | 'fr' | 'ar';

export type BlockedWordsByLang = {
  en: string[];
  fr: string[];
  ar: string[];
};

/** Built-in defaults (before per-school ADD/REMOVE overrides). */
export function blockedWordsByLang(): BlockedWordsByLang {
  return { en: [...EN], fr: [...FR], ar: [...AR] };
}

export function flattenBlockedCatalog(byLang: BlockedWordsByLang): string[] {
  return Array.from(
    new Set(
      [...byLang.en, ...byLang.fr, ...byLang.ar]
        .map((w) => w.trim())
        .filter((w) => w.length > 0),
    ),
  );
}

/** Flattened unique defaults used when no school context is available. */
export const BLOCKED_WORDS: string[] = flattenBlockedCatalog(blockedWordsByLang());

/** Normalize for matching: casefold, strip combining marks, unify Arabic letters. */
export function normalizeForBlocklist(input: string): string {
  let s = input.normalize('NFKD');
  // Strip combining diacritics (Latin + Arabic harakat)
  s = s.replace(/\p{M}+/gu, '');
  s = s.toLowerCase();
  // Tatweel / punctuation noise
  s = s.replace(/[\u0640]/g, '');
  // Hyphen last so it is literal (not a range); en-dash is U+2013
  s = s.replace(/[._*•·\u2013-]+/g, ' ');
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
export function findBlockedWords(
  text: string,
  dictionary: string[] = BLOCKED_WORDS,
): string[] {
  const normalized = normalizeForBlocklist(text);
  if (!normalized) return [];
  const hits: string[] = [];
  for (const raw of dictionary) {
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
