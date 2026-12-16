import { z } from "zod";
import { getLanguage } from "./languages";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const prepareDubSchema = z.object({
  fileName: z.string().min(1).max(200),
  source: z.string().refine((v) => v === "auto" || !!getLanguage(v), "Unknown source language"),
  target: z.string().refine((v) => !!getLanguage(v), "Unknown target language"),
  mode: z.enum(["dubbing", "subtitles"]).default("dubbing"),
  burnSubtitles: z.boolean().default(false),
  clone: z.boolean(),
  estimate: z.number().positive().max(10800),
}).refine((v) => v.source !== v.target, "Choose different languages").refine((v) => v.mode === "subtitles" || getLanguage(v.target)?.supportsDubbing === true, "Choose a Dubbing & Subtitles target");
export const jobSchema = z.object({ id: z.uuid() });
export type DubState = {
  id: string;
  status: string;
  message: string | null;
  fileName: string;
  target: string;
  mode: "dubbing" | "subtitles";
  burnSubtitles: boolean;
  audio: string | null;
  srt: string | null;
  video: string | null;
  videoExtension: "mp4" | "webm" | null;
};
export const segmentSchema = z.object({ start_s: z.number().nonnegative(), end_s: z.number().nonnegative(), translation: z.string().nullable().optional() });
export function transcriptToSrt(segments: z.infer<typeof segmentSchema>[]): string {
  const timestamp = (seconds: number) => {
    const ms = Math.round(seconds * 1000);
    return `${String(Math.floor(ms / 3600000)).padStart(2, "0")}:${String(Math.floor(ms / 60000) % 60).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`;
  };
  return segments.filter((s) => s.translation?.trim() && s.end_s > s.start_s).map((s, i) => `${i + 1}\n${timestamp(s.start_s)} --> ${timestamp(s.end_s)}\n${s.translation?.trim()}\n`).join("\n");
}
export function verifiedCreditCost(status: string, seconds: number | null, hasAudio: boolean, srt: string | null, rate = 1): number | null {
  if (status !== "completed" || !hasAudio || !srt?.trim() || seconds === null || !Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(rate) || rate < 0) return null;
  return Math.max(1, Math.ceil(seconds * rate));
}
