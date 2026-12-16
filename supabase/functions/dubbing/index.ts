import { createClient } from "npm:@supabase/supabase-js@2.58.0";
import { z } from "npm:zod@3.24.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function fail(message: string, status = 400): Response {
  return json({ error: message }, status);
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

function userClient(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function adminClient() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function authenticate(req: Request): Promise<string | null> {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.split(".").length !== 3) return null;
  const { data, error } = await userClient(token).auth.getUser();
  if (error || !data.user) return null;
  return data.user.id;
}

// ---------- schemas ----------

const languageCodes = z.string().min(2).max(12);
const prepareSchema = z.object({
  action: z.literal("prepare"),
  fileName: z.string().min(1).max(200),
  source: languageCodes,
  target: languageCodes,
  mode: z.enum(["dubbing", "subtitles"]),
  burnSubtitles: z.boolean(),
  clone: z.boolean(),
  estimate: z.number().positive().max(10800),
}).refine((v) => v.source !== v.target);
const jobSchema = z.object({ action: z.enum(["start", "check", "abandon"]), id: z.string().uuid() });
const requestSchema = z.union([prepareSchema, jobSchema]);

// ---------- ElevenLabs ----------

const projectSchema = z.object({
  project_id: z.string(),
  status: z.string(),
  language_ids: z.array(z.string()).optional(),
  media: z.object({ duration_s: z.number().nullable().optional() }).nullable().optional(),
});
const targetSchema = z.object({
  language_id: z.string(),
  status: z.string(),
  outputs: z.object({ lossless_audio: z.string().url().nullable().optional() }).nullable().optional(),
});
const segmentSchema = z.object({
  start_s: z.number().nonnegative(),
  end_s: z.number().nonnegative(),
  translation: z.string().nullable().optional(),
});

type Project = z.infer<typeof projectSchema>;
type Target = z.infer<typeof targetSchema>;
type JobRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  language_id: string | null;
  source_language: string;
  target_language: string;
  clone_voice: boolean;
  mode: "dubbing" | "subtitles";
  burn_subtitles: boolean;
  credit_rate: number;
  credit_cost_seconds: number | null;
  duration_seconds: number | null;
  srt: string | null;
  status: string;
  error_message: string | null;
  charged_at: string | null;
  source_path: string;
};

async function elevenRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const key = Deno.env.get("ELEVENLABS_API_KEY");
  if (!key) throw new Error("ElevenLabs is not configured yet.");
  const headers = new Headers(init.headers);
  headers.set("xi-api-key", key);
  const response = await fetch(`https://api.elevenlabs.io/v1${path}`, { ...init, headers });
  if (!response.ok) {
    console.error("ElevenLabs request failed", response.status);
    await response.body?.cancel();
    throw new Error(
      response.status === 401
        ? "ElevenLabs rejected the API key. Check its access settings."
        : response.status === 402 || response.status === 429
        ? "ElevenLabs balance or usage limit reached. Check your ElevenLabs account."
        : response.status === 403
        ? "Your ElevenLabs key or plan does not permit this dubbing request."
        : `ElevenLabs could not complete the request (${response.status}). Try checking the job again.`,
    );
  }
  return response;
}

function srtTimestamp(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const hh = String(Math.floor(ms / 3600000)).padStart(2, "0");
  const mm = String(Math.floor(ms / 60000) % 60).padStart(2, "0");
  const ss = String(Math.floor(ms / 1000) % 60).padStart(2, "0");
  const mmm = String(ms % 1000).padStart(3, "0");
  return `${hh}:${mm}:${ss},${mmm}`;
}

function transcriptToSrt(segments: Array<{ start_s: number; end_s: number; translation?: string | null }>): string {
  return segments
    .filter((s) => s.translation?.trim() && s.end_s > s.start_s)
    .map((s, i) => `${i + 1}\n${srtTimestamp(s.start_s)} --> ${srtTimestamp(s.end_s)}\n${s.translation?.trim()}\n`)
    .join("\n");
}

function verifiedCreditCost(seconds: number | null, hasAudio: boolean, srt: string | null, rate: number): number | null {
  if (!hasAudio || !srt?.trim() || seconds === null || !Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(rate) || rate < 0) return null;
  return Math.max(1, Math.ceil(seconds * rate));
}

// ---------- job helpers ----------

async function loadJob(db: ReturnType<typeof adminClient>, id: string, userId: string): Promise<JobRow> {
  const { data, error } = await db.from("dubbing_jobs").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error || !data) throw new Error("Dubbing job not found.");
  return data as JobRow;
}

async function updateJob(db: ReturnType<typeof adminClient>, id: string, values: Partial<JobRow>): Promise<void> {
  const { error } = await db.from("dubbing_jobs").update(values).eq("id", id);
  if (error) throw new Error("Could not save dubbing progress. Check the job again.");
}

function jobState(j: JobRow, audio: string | null = null) {
  return {
    id: j.id,
    status: j.status,
    message: j.error_message,
    fileName: j.file_name,
    target: j.target_language,
    mode: j.mode,
    burnSubtitles: j.burn_subtitles,
    audio: j.status === "completed" ? audio : null,
    srt: j.status === "completed" ? j.srt : null,
    video: null,
    videoExtension: null,
  };
}

async function readTarget(j: JobRow): Promise<Target> {
  if (!j.project_id || !j.language_id) throw new Error("Dubbing project is not available. Please try again.");
  const response = await elevenRequest(`/dubbing/project/${encodeURIComponent(j.project_id)}/language/${encodeURIComponent(j.language_id)}`);
  return targetSchema.parse(await response.json());
}

async function syncJob(id: string, userId: string) {
  const db = adminClient();
  let j = await loadJob(db, id, userId);
  if (j.status === "failed" || j.status === "uploading") return jobState(j);
  if (!j.project_id) throw new Error("Dubbing project is not available. Please try again.");
  const project: Project = projectSchema.parse(await (await elevenRequest(`/dubbing/project/${encodeURIComponent(j.project_id)}`)).json());
  if (project.status === "failed") {
    await updateJob(db, id, { status: "failed", error_message: "ElevenLabs could not process this source. No app credits were charged." });
    return jobState(await loadJob(db, id, userId));
  }
  if (!j.language_id) return jobState(j);
  const target = await readTarget(j);
  if (target.status === "failed" || target.status === "stale") {
    await updateJob(db, id, { status: "failed", error_message: "ElevenLabs did not produce a current dub. No app credits were charged." });
    return jobState(await loadJob(db, id, userId));
  }
  if (target.status !== "completed") {
    await updateJob(db, id, { status: project.status === "ready" ? "processing" : "preparing" });
    return jobState(await loadJob(db, id, userId));
  }
  const audio = target.outputs?.lossless_audio ?? null;
  if (j.mode === "dubbing" && !audio) throw new Error("The dubbed audio is not available yet. Check again shortly.");
  if (!j.charged_at) {
    const transcript = z.object({ segments: z.array(segmentSchema).max(20000) }).parse(
      await (await elevenRequest(`/dubbing/project/${encodeURIComponent(j.project_id)}/language/${encodeURIComponent(j.language_id)}/transcript`)).json(),
    );
    const srt = transcriptToSrt(transcript.segments);
    const seconds = verifiedCreditCost(project.media?.duration_s ?? null, j.mode === "subtitles" || !!audio, srt, j.credit_rate);
    if (seconds === null) throw new Error("Subtitles or source duration are not ready. No credits charged; check again shortly.");
    if (j.mode === "dubbing" && audio) {
      const verification = await fetch(audio, { headers: { Range: "bytes=0-3" } });
      if (!verification.ok) {
        await verification.body?.cancel();
        throw new Error("The audio is not downloadable yet. No credits charged.");
      }
      const reader = verification.body?.getReader();
      const first = await reader?.read();
      await reader?.cancel();
      if (!first?.value?.byteLength) throw new Error("The output audio is empty. No credits charged.");
    }
    const { error: saveError } = await db
      .from("dubbing_jobs")
      .update({ status: "processing", duration_seconds: Math.ceil(project.media?.duration_s ?? 0), credit_cost_seconds: seconds, srt })
      .eq("id", id)
      .is("charged_at", null);
    if (saveError) throw new Error("Could not save verified output. Check this job again.");
    const { data: charged, error: chargeError } = await db.rpc("finish_dubbing_job", { _job_id: id });
    if (chargeError) throw new Error("Could not finalize your credits. Check this job again; do not upload again.");
    if (!charged) await updateJob(db, id, { error_message: "Your completed job needs more app credits. Upgrade, then check this job again." });
    j = await loadJob(db, id, userId);
  }
  return jobState(j, j.mode === "dubbing" ? audio : null);
}

async function startJob(id: string, userId: string) {
  const db = adminClient();
  const j = await loadJob(db, id, userId);
  if (j.status !== "uploading") return syncJob(id, userId);
  const { data: claimed, error: claimError } = await db
    .from("dubbing_jobs")
    .update({ status: "queued" })
    .eq("id", id)
    .eq("status", "uploading")
    .select("id")
    .maybeSingle();
  if (claimError || !claimed) throw new Error("This upload is already being started. Check its status.");
  try {
    const { data: signed, error: signingError } = await db.storage.from("dubbing-sources").createSignedUrl(j.source_path, 3600);
    if (signingError || !signed) throw new Error("Source upload was not found. Upload the file again.");
    const form = new FormData();
    form.set("source_url", signed.signedUrl);
    form.set("source_language", j.source_language);
    form.set("reference", id);
    form.set("model_id", "dubbing_v2");
    const project = projectSchema.parse(await (await elevenRequest("/dubbing/project", { method: "POST", body: form })).json());
    await updateJob(db, id, { project_id: project.project_id });
    const target = targetSchema.parse(
      await (
        await elevenRequest(`/dubbing/project/${encodeURIComponent(project.project_id)}/language`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target_language: j.target_language, voice_settings: { cloning_strength: j.clone_voice ? 7 : 0 } }),
        })
      ).json(),
    );
    await updateJob(db, id, { language_id: target.language_id });
    return jobState(await loadJob(db, id, userId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start dubbing.";
    await updateJob(db, id, { status: "failed", error_message: `${message} No app credits charged.` });
    return jobState(await loadJob(db, id, userId));
  }
}

async function prepare(input: z.infer<typeof prepareSchema>, userId: string) {
  if (!Deno.env.get("ELEVENLABS_API_KEY")) throw new Error("ElevenLabs is not configured yet.");
  const db = adminClient();
  const [{ data: balance }, { data: roles }, { data: settings }] = await Promise.all([
    db.from("user_credits").select("balance_seconds").eq("user_id", userId).maybeSingle(),
    db.from("user_roles").select("role").eq("user_id", userId),
    db.from("app_settings").select("dubbing_rate,subtitles_rate").eq("id", "default").maybeSingle(),
  ]);
  const rate = Number(input.mode === "subtitles" ? settings?.subtitles_rate ?? 0.5 : settings?.dubbing_rate ?? 1);
  const estimateCost = Math.max(1, Math.ceil(input.estimate * rate));
  if (!roles?.some((r: { role: string }) => r.role === "admin") && (balance?.balance_seconds ?? 0) < estimateCost) {
    throw new Error("Not enough credits. Please upgrade.");
  }
  await db
    .from("dubbing_jobs")
    .update({ status: "failed", error_message: "Upload expired. No credits charged." })
    .eq("user_id", userId)
    .eq("status", "uploading")
    .lt("created_at", new Date(Date.now() - 3600000).toISOString());
  const id = crypto.randomUUID();
  const path = `${userId}/${id}/source`;
  const { error } = await db.from("dubbing_jobs").insert({
    id,
    user_id: userId,
    source_path: path,
    file_name: input.fileName,
    source_language: input.source,
    target_language: input.target,
    clone_voice: input.clone,
    mode: input.mode,
    burn_subtitles: input.burnSubtitles,
    credit_rate: rate,
  });
  if (error) throw new Error("You already have an unfinished job. Check it below before starting another.");
  return { id, path };
}

// ---------- download ----------

async function download(req: Request, userId: string): Promise<Response> {
  const url = new URL(req.url);
  const id = z.string().uuid().safeParse(url.searchParams.get("id"));
  const type = url.searchParams.get("type") ?? "audio";
  if (!id.success) return fail("Invalid job", 400);
  const db = adminClient();
  const j = await loadJob(db, id.data, userId);
  if (j.status !== "completed" || !j.charged_at) return fail("Output not ready", 409);
  if (type === "srt") {
    return new Response(j.srt ?? "", {
      headers: {
        ...corsHeaders,
        "Cache-Control": "private, no-store",
        "Content-Type": "application/x-subrip; charset=utf-8",
        "Content-Disposition": `attachment; filename="subtitles-${j.target_language}.srt"`,
      },
    });
  }
  if (type === "source") {
    const { data: signed, error } = await db.storage.from("dubbing-sources").createSignedUrl(j.source_path, 600);
    if (error || !signed) return fail("Source unavailable", 409);
    const sourceResponse = await fetch(signed.signedUrl);
    if (!sourceResponse.ok) {
      await sourceResponse.body?.cancel();
      return fail("Source unavailable", 409);
    }
    return new Response(sourceResponse.body, {
      headers: { ...corsHeaders, "Cache-Control": "private, no-store", "Content-Type": sourceResponse.headers.get("content-type") ?? "application/octet-stream" },
    });
  }
  if (type !== "audio") return fail("Unknown download type", 400);
  if (!j.project_id || !j.language_id) return fail("Dubbing is not started yet.", 409);
  const target = await readTarget(j);
  const audio = target.outputs?.lossless_audio;
  if (!audio) return fail("Output unavailable", 409);
  const upstream = await fetch(audio);
  if (!upstream.ok) {
    await upstream.body?.cancel();
    return fail("Output temporarily unavailable", 502);
  }
  return new Response(upstream.body, {
    headers: {
      ...corsHeaders,
      "Cache-Control": "private, no-store",
      "Content-Type": "audio/flac",
      "Content-Disposition": `attachment; filename="dubbed-${j.target_language}.flac"`,
    },
  });
}

// ---------- entry ----------

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const userId = await authenticate(req);
    if (!userId) return fail("Sign in required", 401);
    if (req.method === "GET") return await download(req, userId);
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) return fail("Invalid request", 400);
    const body = parsed.data;
    if (body.action === "prepare") return json(await prepare(body, userId));
    if (body.action === "start") return json(await startJob(body.id, userId));
    if (body.action === "check") return json(await syncJob(body.id, userId));
    const db = adminClient();
    const job = await loadJob(db, body.id, userId);
    if (job.status === "uploading") {
      await updateJob(db, job.id, { status: "failed", error_message: "Upload failed. No credits charged." });
    }
    return json({ ok: true });
  } catch (error) {
    console.error("dubbing function error", error);
    return json({ error: error instanceof Error ? error.message : "The dubbing service is temporarily unavailable." }, 500);
  }
});
