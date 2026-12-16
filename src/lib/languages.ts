export const DUBBING_LANGUAGE_CODES = [
  "ar", "en", "fr", "es", "de", "it", "pt", "nl",
  "ru", "tr", "hi", "ur", "bn", "pa", "zh", "ja",
  "ko", "id", "ms", "vi", "th", "pl", "uk", "ro",
  "el", "cs", "sv", "da", "fi", "no", "he", "fa",
] as const;

export const SUBTITLE_ONLY_LANGUAGE_CODES = [
  "af", "ak", "am", "as", "ay", "az", "ba", "be",
  "bg", "bm", "bo", "br", "bs", "ca", "ce", "co",
  "cy", "dv", "dz", "ee", "eo", "et", "eu", "ff",
  "fj", "fo", "fy", "ga", "gd", "gl", "gn", "gu",
  "gv", "ha", "hr", "ht", "hu", "hy", "ig", "is",
  "iu", "jv", "ka", "kk", "kl", "km", "kn", "ks",
  "ku", "ky", "la", "lb", "lg", "ln", "lo", "lt",
  "lv", "mg", "mi", "mk", "ml", "mn", "mr", "mt",
  "my", "ne", "nn", "ny", "oc", "om", "or", "os",
  "ps", "qu", "rm", "rn", "rw", "sa", "sc", "sd",
  "se", "sg", "si", "sk", "sl", "sm", "sn", "so",
  "sq", "sr", "ss", "st", "su", "sw", "ta", "te",
  "tg", "ti", "tk", "tl", "tn", "to", "ts", "tt",
  "tw", "ug", "uz", "ve", "wo", "xh", "yi", "yo",
  "zu", "yue", "fil", "ckb", "mni", "sat", "mai", "kok",
] as const;

const dubbingCodes = new Set<string>(DUBBING_LANGUAGE_CODES);

export type Language = {
  code: string;
  en: string;
  ar: string;
  supportsDubbing: boolean;
};

const englishNames = new Intl.DisplayNames(["en"], { type: "language" });
const arabicNames = new Intl.DisplayNames(["ar"], { type: "language" });

function languageFromCode(code: string): Language {
  return {
    code,
    en: englishNames.of(code) ?? code,
    ar: arabicNames.of(code) ?? code,
    supportsDubbing: dubbingCodes.has(code),
  };
}

export const LANGUAGES: Language[] = [
  ...DUBBING_LANGUAGE_CODES,
  ...SUBTITLE_ONLY_LANGUAGE_CODES,
].map(languageFromCode);

export function getLanguage(code: string): Language | undefined {
  return LANGUAGES.find((language) => language.code === code);
}
