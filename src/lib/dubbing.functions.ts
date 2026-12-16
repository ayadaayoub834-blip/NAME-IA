import { supabase } from "@/integrations/supabase/client";
import { prepareDubSchema, jobSchema, type DubState } from "./dubbing";

const FUNCTION_URL = `${import.meta.env['VITE_SUPABASE_URL']}/functions/v1/dubbing`;

type JobRow = {
  id: string;
  status: string;
  file_name: string;
  target_language: string;
  error_message: string | null;
  mode: "dubbing" | "subtitles";
  burn_subtitles: boolean;
  created_at: string;
};

async function callFunction(body: Record<string, unknown> | null, id?: string, type?: "audio" | "srt" | "source"): Promise<Response> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Sign in to continue.");
  const url = id ? `${FUNCTION_URL}?id=${encodeURIComponent(id)}${type && type !== "audio" ? `&type=${type}` : ""}` : FUNCTION_URL;
  const response = await fetch(url, {
    method: id ? "GET" : "POST",
    headers: { Authorization: `Bearer ${data.session.access_token}`, "Content-Type": "application/json" },
    ...(id ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    let message = "The dubbing service is temporarily unavailable.";
    try {
      const payload = await response.json();
      if (typeof payload?.error === "string") message = payload.error;
    } catch {
      // non-JSON error body: keep the generic message
    }
    throw new Error(message);
  }
  return response;
}

async function postJob<T>(body: Record<string, unknown>): Promise<T> {
  const response = await callFunction(body);
  return (await response.json()) as T;
}

export const prepareDub = async ({ data: input }: { data: unknown }): Promise<{ id: string; path: string }> => {
  const parsed = prepareDubSchema.parse(input);
  return postJob({ action: "prepare", ...parsed });
};

export const startDub = async ({ data: input }: { data: unknown }): Promise<DubState> => {
  const { id } = jobSchema.parse(input);
  return postJob({ action: "start", id });
};

export const checkDub = async ({ data: input }: { data: unknown }): Promise<DubState> => {
  const { id } = jobSchema.parse(input);
  return postJob({ action: "check", id });
};

export const recentDubs = async (): Promise<JobRow[]> => {
  const { data, error } = await supabase
    .from("dubbing_jobs")
    .select("id,status,file_name,target_language,error_message,mode,burn_subtitles,created_at")
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw new Error("Could not load your dubbing jobs.");
  return (data ?? []) as unknown as JobRow[];
};

export const abandonUpload = async ({ data: input }: { data: unknown }): Promise<{ ok: true }> => {
  const { id } = jobSchema.parse(input);
  return postJob({ action: "abandon", id });
};

export async function downloadOutput(id: string, type: "audio" | "srt" | "source"): Promise<Blob> {
  const response = await callFunction(null, id, type);
  return response.blob();
}
