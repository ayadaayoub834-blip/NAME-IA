import { describe, expect, it } from "vitest";

import { DUBBING_LANGUAGE_CODES, LANGUAGES } from "@/lib/languages";

describe("language support rules", () => {
  it("offers more than 100 global languages", () => {
    expect(LANGUAGES.length).toBeGreaterThan(100);
  });

  it("marks exactly 32 languages for dubbing and subtitles", () => {
    expect(DUBBING_LANGUAGE_CODES).toHaveLength(32);
    expect(LANGUAGES.filter((language) => language.supportsDubbing)).toHaveLength(32);
  });

  it("marks every remaining language as subtitles only", () => {
    expect(LANGUAGES.filter((language) => !language.supportsDubbing)).toHaveLength(LANGUAGES.length - 32);
  });

  it("keeps language codes unique", () => {
    expect(new Set(LANGUAGES.map((language) => language.code)).size).toBe(LANGUAGES.length);
  });
});
