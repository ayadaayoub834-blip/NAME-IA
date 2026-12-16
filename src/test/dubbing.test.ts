import { describe, expect, it } from "vitest";
import { prepareDubSchema, transcriptToSrt, verifiedCreditCost } from "@/lib/dubbing";

describe("real dubbing rules", () => {
  it.each(["queued", "preparing", "processing", "failed"])("does not bill %s jobs", (status) => {
    expect(verifiedCreditCost(status, 2.5, true, "subtitle")).toBeNull();
  });
  it("requires real downloadable audio and subtitles before billing", () => {
    expect(verifiedCreditCost("completed", 2.5, false, "subtitle")).toBeNull();
    expect(verifiedCreditCost("completed", 2.5, true, "")).toBeNull();
  });
  it("uses verified media duration rounded up on success", () => {
    expect(verifiedCreditCost("completed", 2.5, true, "subtitle")).toBe(3);
    expect(verifiedCreditCost("completed", null, true, "subtitle")).toBeNull();
  });
  it("exports translated text with real SRT timing", () => {
    expect(transcriptToSrt([{ start_s: 0.1, end_s: 2.567, translation: "مرحبا" }])).toBe("1\n00:00:00,100 --> 00:00:02,567\nمرحبا\n");
  });
  it("never substitutes source text for missing translations", () => {
    expect(transcriptToSrt([{ start_s: 0, end_s: 2, translation: null }])).toBe("");
  });
  it("rejects subtitle-only targets before a paid dubbing call", () => {
    expect(prepareDubSchema.safeParse({ fileName: "test.mp4", source: "en", target: "af", clone: true, estimate: 2 }).success).toBe(false);
  });
});
