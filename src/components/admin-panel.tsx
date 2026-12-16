import { useEffect, useState } from "react";
import { Save, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";

import {
  getAdminSettings,
  listAdminUsers,
  saveAdminSettings,
  setAdminCredits,
  setAdminRole,
  type AdminSettings,
  type AdminUser,
} from "@/lib/admin.functions";
import type { UiLanguage } from "@/hooks/use-ui-language";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const COPY = {
  en: {
    title: "Admin control panel",
    description: "Manage free trials, credit rates, plan limits, and account access.",
    settings: "Platform settings",
    trial: "Free trial seconds",
    dubbingRate: "Dubbing credits per second",
    subtitlesRate: "Subtitle credits per second",
    proPrice: "Pro price / month",
    proCredits: "Pro credits / month",
    businessPrice: "Business price / month",
    businessCredits: "Business credits / month",
    save: "Save settings",
    users: "Registered users",
    email: "Email",
    credits: "Credits",
    role: "Role",
    actions: "Actions",
    update: "Update",
    admin: "Admin",
    user: "User",
    loading: "Loading admin data…",
    saved: "Admin settings saved.",
    updated: "Account updated.",
    error: "Could not update the admin panel.",
  },
  ar: {
    title: "لوحة تحكم المدير",
    description: "إدارة التجربة المجانية ومعدلات الرصيد وحدود الخطط وصلاحيات الحسابات.",
    settings: "إعدادات المنصة",
    trial: "ثواني التجربة المجانية",
    dubbingRate: "رصيد الدبلجة لكل ثانية",
    subtitlesRate: "رصيد الترجمة لكل ثانية",
    proPrice: "سعر الاحترافية / شهريًا",
    proCredits: "رصيد الاحترافية / شهريًا",
    businessPrice: "سعر الأعمال / شهريًا",
    businessCredits: "رصيد الأعمال / شهريًا",
    save: "حفظ الإعدادات",
    users: "المستخدمون المسجلون",
    email: "البريد الإلكتروني",
    credits: "الرصيد",
    role: "الصلاحية",
    actions: "الإجراءات",
    update: "تحديث",
    admin: "مدير",
    user: "مستخدم",
    loading: "جارٍ تحميل بيانات المدير…",
    saved: "تم حفظ إعدادات المدير.",
    updated: "تم تحديث الحساب.",
    error: "تعذر تحديث لوحة المدير.",
  },
};

const DEFAULT_SETTINGS: AdminSettings = {
  trialSeconds: 60,
  dubbingRate: 1,
  subtitlesRate: 0.5,
  proPrice: 19,
  proMonthlyCredits: 1800,
  businessPrice: 49,
  businessMonthlyCredits: 12000,
};

export function AdminPanel({ ui, onClose }: { ui: UiLanguage; onClose: () => void }) {
  const t = COPY[ui];
  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_SETTINGS);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingUser, setUpdatingUser] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getAdminSettings(), listAdminUsers()])
      .then(([nextSettings, nextUsers]) => {
        if (!active) return;
        setSettings(nextSettings);
        setUsers(nextUsers);
      })
      .catch((error: unknown) => {
        console.error(error);
        if (active) toast.error(t.error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t.error]);

  const updateSetting = (key: keyof AdminSettings, value: string) => {
    const parsed = Number(value);
    setSettings((current) => ({ ...current, [key]: Number.isFinite(parsed) ? parsed : 0 }));
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      await saveAdminSettings({ data: settings });
      toast.success(t.saved);
    } catch (error) {
      console.error(error);
      toast.error(t.error);
    } finally {
      setSaving(false);
    }
  };

  const updateCredits = async (user: AdminUser) => {
    setUpdatingUser(user.id);
    try {
      await setAdminCredits({ data: { userId: user.id, balanceSeconds: user.balanceSeconds } });
      toast.success(t.updated);
    } catch (error) {
      console.error(error);
      toast.error(t.error);
    } finally {
      setUpdatingUser(null);
    }
  };

  const updateRole = async (user: AdminUser, role: "admin" | "user") => {
    setUpdatingUser(user.id);
    try {
      await setAdminRole({ data: { userId: user.id, role } });
      setUsers((current) => current.map((item) => item.id === user.id ? { ...item, role } : item));
      toast.success(t.updated);
    } catch (error) {
      console.error(error);
      toast.error(t.error);
    } finally {
      setUpdatingUser(null);
    }
  };

  return (
    <section id="admin-panel" className="mx-auto max-w-6xl space-y-6 rounded-3xl border bg-card p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"><ShieldCheck className="size-3.5" />BABEL ADMIN</p>
          <h2 className="text-2xl font-extrabold tracking-tight">{t.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t.description}</p>
        </div>
        <Button variant="outline" onClick={onClose}>{ui === "en" ? "Back to workspace" : "العودة إلى مساحة العمل"}</Button>
      </div>

      {loading ? <p className="text-sm text-muted-foreground">{t.loading}</p> : (
        <>
          <div className="rounded-2xl border p-4 sm:p-5">
            <h3 className="mb-4 flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-primary" />{t.settings}</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {([
                ["trialSeconds", t.trial],
                ["dubbingRate", t.dubbingRate],
                ["subtitlesRate", t.subtitlesRate],
                ["proPrice", t.proPrice],
                ["proMonthlyCredits", t.proCredits],
                ["businessPrice", t.businessPrice],
                ["businessMonthlyCredits", t.businessCredits],
              ] as Array<[keyof AdminSettings, string]>).map(([key, label]) => (
                <label key={key} className="space-y-1.5 text-sm font-medium">
                  <Label>{label}</Label>
                  <Input type="number" min="0" step={key.includes("Rate") || key.includes("Price") ? "0.01" : "1"} value={settings[key]} onChange={(event) => updateSetting(key, event.target.value)} />
                </label>
              ))}
            </div>
            <Button className="mt-5" disabled={saving} onClick={() => void saveSettings()}><Save className="size-4" />{saving ? "…" : t.save}</Button>
          </div>

          <div className="rounded-2xl border p-4 sm:p-5">
            <h3 className="mb-4 flex items-center gap-2 font-semibold"><Users className="size-4 text-primary" />{t.users}</h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="px-3 py-3">{t.email}</th><th className="px-3 py-3">{t.credits}</th><th className="px-3 py-3">{t.role}</th><th className="px-3 py-3">{t.actions}</th></tr>
                </thead>
                <tbody className="divide-y">
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td className="px-3 py-3 font-medium">{user.email}</td>
                      <td className="px-3 py-3"><Input className="w-32" type="number" min="0" value={user.balanceSeconds} onChange={(event) => { const balanceSeconds = Number(event.target.value); setUsers((current) => current.map((item) => item.id === user.id ? { ...item, balanceSeconds: Number.isFinite(balanceSeconds) ? balanceSeconds : 0 } : item)); }} /></td>
                      <td className="px-3 py-3">
                        <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={user.role} disabled={updatingUser === user.id || user.email.toLowerCase() === "ayadaayoub834@gmail.com"} onChange={(event) => void updateRole(user, event.target.value as "admin" | "user")}>
                          <option value="user">{t.user}</option>
                          <option value="admin">{t.admin}</option>
                        </select>
                      </td>
                      <td className="px-3 py-3"><Button size="sm" variant="outline" disabled={updatingUser === user.id} onClick={() => void updateCredits(user)}>{t.update}</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
