import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useUiLanguage } from "@/hooks/use-ui-language";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new BABEL password" },
      { name: "description", content: "Securely choose a new password for your BABEL account." },
      { property: "og:title", content: "Choose a new BABEL password" },
      { property: "og:description", content: "Set a new password and return to your BABEL account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

const COPY = {
  en: {
    title: "Choose a new password",
    sub: "Use at least 6 characters for your new password.",
    label: "New password",
    placeholder: "Enter your new password",
    submit: "Update password",
    working: "Updating…",
    invalid: "This reset link is invalid or incomplete. Request a new link from the sign-in page.",
    request: "Request a new link",
  },
  ar: {
    title: "اختر كلمة مرور جديدة",
    sub: "استخدم 6 أحرف على الأقل لكلمة المرور الجديدة.",
    label: "كلمة المرور الجديدة",
    placeholder: "أدخل كلمة المرور الجديدة",
    submit: "تحديث كلمة المرور",
    working: "جارٍ التحديث…",
    invalid: "رابط إعادة التعيين غير صالح أو غير مكتمل. اطلب رابطًا جديدًا من صفحة تسجيل الدخول.",
    request: "طلب رابط جديد",
  },
};

function ResetPasswordPage() {
  const navigate = useNavigate();
  const { ui, setUi } = useUiLanguage();
  const t = COPY[ui];
  const [password, setPassword] = useState("");
  const [isRecovery, setIsRecovery] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    setIsRecovery(hash.get("type") === "recovery");
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await navigate({ to: "/", replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="group flex items-center gap-3 text-lg font-bold">
          <img src="/image.png" alt="BABEL" className="size-11 rounded-xl object-cover shadow-sm transition-transform group-hover:scale-105" />
          <span><span className="block tracking-[0.18em]">BABEL</span><span className="hidden text-[10px] font-medium tracking-wide text-muted-foreground sm:block">Every Word Connects Worlds</span></span>
        </Link>
        <Button variant="outline" size="sm" onClick={() => setUi(ui === "en" ? "ar" : "en")}>
          {ui === "en" ? "العربية" : "English"}
        </Button>
      </header>
      <main className="mx-auto grid max-w-md px-4 py-10">
        <section className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <KeyRound className="size-6" />
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight">{t.title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t.sub}</p>

          {isRecovery === true ? (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">{t.label}</Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={t.placeholder}
                  dir="ltr"
                  className="text-left"
                />
              </div>
              {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? t.working : t.submit}
              </Button>
            </form>
          ) : isRecovery === false ? (
            <div className="mt-6">
              <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t.invalid}</p>
              <Button asChild variant="outline" className="mt-4 w-full">
                <Link to="/auth">{t.request}</Link>
              </Button>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
