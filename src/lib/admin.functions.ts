import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_EMAIL = "ayadaayoub834@gmail.com";
const FUNCTION_URL = `${import.meta.env['VITE_SUPABASE_URL']}/functions/v1/admin`;

const settingsSchema = z.object({
  trialSeconds: z.number().int().min(0).max(86400),
  dubbingRate: z.number().min(0).max(100),
  subtitlesRate: z.number().min(0).max(100),
  proPrice: z.number().min(0).max(100000),
  proMonthlyCredits: z.number().int().min(0).max(100000000),
  businessPrice: z.number().min(0).max(100000),
  businessMonthlyCredits: z.number().int().min(0).max(100000000),
});
const creditSchema = z.object({ userId: z.string().uuid(), balanceSeconds: z.number().int().min(0).max(100000000) });
const roleSchema = z.object({ userId: z.string().uuid(), role: z.enum(["admin", "user"]) });

export type AdminSettings = z.infer<typeof settingsSchema>;
export type AdminUser = {
  id: string;
  email: string;
  createdAt: string;
  balanceSeconds: number;
  role: "admin" | "user";
};

const defaultSettings: AdminSettings = {
  trialSeconds: 60,
  dubbingRate: 1,
  subtitlesRate: 0.5,
  proPrice: 19,
  proMonthlyCredits: 1800,
  businessPrice: 49,
  businessMonthlyCredits: 12000,
};

type AdminPayload =
  | ({ action: "save-settings" } & AdminSettings)
  | ({ action: "set-credits" } & z.infer<typeof creditSchema>)
  | ({ action: "set-role" } & z.infer<typeof roleSchema>);

async function callAdmin(body: AdminPayload | null): Promise<Response> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error("Sign in required.");
  const response = await fetch(FUNCTION_URL, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    let message = "Could not reach the admin panel.";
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

export async function getAdminSettings(): Promise<AdminSettings> {
  const response = await callAdmin(null);
  const payload = await response.json();
  const parsed = z.object({ settings: settingsSchema.nullable(), users: z.array(z.any()) }).parse(payload);
  return parsed.settings ?? defaultSettings;
}

export async function listAdminUsers(): Promise<AdminUser[]> {
  const response = await callAdmin(null);
  const payload = await response.json();
  return z
    .object({
      users: z.array(
        z.object({
          id: z.string(),
          email: z.string(),
          createdAt: z.string(),
          balanceSeconds: z.number(),
          role: z.enum(["admin", "user"]),
        }),
      ),
    })
    .parse(payload)
    .users;
}

export async function saveAdminSettings({ data: input }: { data: unknown }): Promise<{ ok: true }> {
  const settings = settingsSchema.parse(input);
  return callAdmin({ action: "save-settings", ...settings }).then(() => ({ ok: true as const }));
}

export async function setAdminCredits({ data: input }: { data: unknown }): Promise<{ ok: true }> {
  const credit = creditSchema.parse(input);
  return callAdmin({ action: "set-credits", ...credit }).then(() => ({ ok: true as const }));
}

export async function setAdminRole({ data: input }: { data: unknown }): Promise<{ ok: true }> {
  const role = roleSchema.parse(input);
  return callAdmin({ action: "set-role", ...role }).then(() => ({ ok: true as const }));
}
