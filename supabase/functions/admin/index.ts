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

const ADMIN_EMAIL = "ayadaayoub834@gmail.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

function adminClient() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function requireAdmin(req: Request) {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.split(".").length !== 3) throw new Error("Sign in required");
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Sign in required");
  const userId = data.user.id;
  const db = adminClient();
  const { data: user, error: userError } = await db.auth.admin.getUserById(userId);
  if (userError || !user.user) throw new Error("Admin access required.");
  if (user.user.email?.toLowerCase() === ADMIN_EMAIL) return { userId, db };
  const { data: role, error: roleError } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (roleError || role?.role !== "admin") throw new Error("Admin access required.");
  return { userId, db };
}

const settingsSchema = z.object({
  action: z.literal("save-settings"),
  trialSeconds: z.number().int().min(0).max(86400),
  dubbingRate: z.number().min(0).max(100),
  subtitlesRate: z.number().min(0).max(100),
  proPrice: z.number().min(0).max(100000),
  proMonthlyCredits: z.number().int().min(0).max(100000000),
  businessPrice: z.number().min(0).max(100000),
  businessMonthlyCredits: z.number().int().min(0).max(100000000),
});
const creditSchema = z.object({
  action: z.literal("set-credits"),
  userId: z.string().uuid(),
  balanceSeconds: z.number().int().min(0).max(100000000),
});
const roleSchema = z.object({
  action: z.literal("set-role"),
  userId: z.string().uuid(),
  role: z.enum(["admin", "user"]),
});
const requestSchema = z.union([settingsSchema, creditSchema, roleSchema]);

const DEFAULT_SETTINGS = {
  trialSeconds: 60,
  dubbingRate: 1,
  subtitlesRate: 0.5,
  proPrice: 19,
  proMonthlyCredits: 1800,
  businessPrice: 49,
  businessMonthlyCredits: 12000,
};

type AdminUser = { id: string; email: string; createdAt: string; balanceSeconds: number; role: "admin" | "user" };

async function getSettings(db: ReturnType<typeof adminClient>) {
  const { data, error } = await db.from("app_settings").select("*").eq("id", "default").maybeSingle();
  if (error) throw new Error("Could not load admin settings.");
  if (!data) return DEFAULT_SETTINGS;
  return {
    trialSeconds: Number(data.trial_seconds),
    dubbingRate: Number(data.dubbing_rate),
    subtitlesRate: Number(data.subtitles_rate),
    proPrice: Number(data.pro_price),
    proMonthlyCredits: Number(data.pro_monthly_credits),
    businessPrice: Number(data.business_price),
    businessMonthlyCredits: Number(data.business_monthly_credits),
  };
}

async function listUsers(db: ReturnType<typeof adminClient>): Promise<AdminUser[]> {
  const [{ data: authData, error: authError }, creditsResult, rolesResult] = await Promise.all([
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    db.from("user_credits").select("user_id,balance_seconds"),
    db.from("user_roles").select("user_id,role"),
  ]);
  if (authError || creditsResult.error || rolesResult.error) throw new Error("Could not load registered users.");
  const credits = new Map<string, number>((creditsResult.data ?? []).map((row: { user_id: string; balance_seconds: number }) => [row.user_id, row.balance_seconds]));
  const roles = new Map<string, "admin" | "user">((rolesResult.data ?? []).map((row: { user_id: string; role: "admin" | "user" }) => [row.user_id, row.role]));
  return (authData.users ?? []).map((user): AdminUser => ({
    id: user.id,
    email: user.email ?? "Unknown email",
    createdAt: user.created_at,
    balanceSeconds: credits.get(user.id) ?? 0,
    role: user.email?.toLowerCase() === ADMIN_EMAIL ? "admin" : roles.get(user.id) ?? "user",
  }));
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const { db } = await requireAdmin(req);
    if (req.method === "GET") {
      const [settings, users] = await Promise.all([getSettings(db), listUsers(db)]);
      return json({ settings, users });
    }
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) return fail("Invalid request");
    const body = parsed.data;
    if (body.action === "save-settings") {
      const { error } = await db
        .from("app_settings")
        .update({
          trial_seconds: body.trialSeconds,
          dubbing_rate: body.dubbingRate,
          subtitles_rate: body.subtitlesRate,
          pro_price: body.proPrice,
          pro_monthly_credits: body.proMonthlyCredits,
          business_price: body.businessPrice,
          business_monthly_credits: body.businessMonthlyCredits,
          updated_at: new Date().toISOString(),
        })
        .eq("id", "default");
      if (error) throw new Error("Could not save admin settings.");
      return json({ ok: true });
    }
    if (body.action === "set-credits") {
      const { error } = await db.rpc("admin_update_user_credits", { _user_id: body.userId, _balance_seconds: body.balanceSeconds });
      if (error) throw new Error("Could not update credits.");
      return json({ ok: true });
    }
    const { error } = await db.rpc("admin_set_user_role", { _user_id: body.userId, _role: body.role });
    if (error) throw new Error("Could not update account role.");
    return json({ ok: true });
  } catch (error) {
    console.error("admin function error", error);
    return json({ error: error instanceof Error ? error.message : "Admin panel is temporarily unavailable." }, error instanceof Error && error.message === "Sign in required" ? 401 : 400);
  }
});
