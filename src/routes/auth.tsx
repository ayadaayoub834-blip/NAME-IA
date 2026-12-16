import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { MailCheck } from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/hooks/use-account";
import { useUiLanguage } from "@/hooks/use-ui-language";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in or create your BABEL account" },
      {
        name: "description",
        content: "Sign in to BABEL or create an account to receive 60 free seconds of AI video dubbing credit.",
      },
      { property: "og:title", content: "Sign in or create your BABEL account" },
      {
        property: "og:description",
        content: "Access your BABEL credit balance and start with 60 free seconds.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

const COPY = {
  en: {
    signInTitle: "Welcome back",
    signUpTitle: "Start with 60 free seconds",
    forgotTitle: "Reset your password",
    signInSub: "Sign in to continue translating and dubbing your videos.",
    signUpSub: "Create your account and get a one-time 60-second credit allowance.",
    forgotSub: "Enter your email and we’ll send you a secure reset link.",
    email: "Email address",
    password: "Password",
    passwordHint: "At least 6 characters",
    signIn: "Sign in",
    signUp: "Create my free account",
    forgot: "Send reset link",
    working: "Please wait…",
    noAccount: "New to BABEL?",
    haveAccount: "Already have an account?",
    createAccount: "Create an account",
    signInInstead: "Sign in instead",
    forgotPassword: "Forgot password?",
    backToSignIn: "Back to sign in",
    or: "or continue with",
    google: "Continue with Google",
    lovable: "Continue with Lovable",
    confirmationTitle: "Check your email",
    confirmationBody: "Click the confirmation link we sent to finish creating your account. Your 60 free seconds are waiting.",
    resetSent: "Check your email for a password reset link.",
    home: "Back to BABEL",
  },
  ar: {
    signInTitle: "مرحبًا بعودتك",
    signUpTitle: "ابدأ مع 60 ثانية مجانية",
    forgotTitle: "إعادة تعيين كلمة المرور",
    signInSub: "سجّل الدخول لمواصلة ترجمة فيديوهاتك ودبلجتها.",
    signUpSub: "أنشئ حسابك واحصل على رصيد 60 ثانية لمرة واحدة.",
    forgotSub: "أدخل بريدك الإلكتروني وسنرسل لك رابط إعادة تعيين آمنًا.",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    passwordHint: "6 أحرف على الأقل",
    signIn: "تسجيل الدخول",
    signUp: "إنشاء حسابي المجاني",
    forgot: "إرسال رابط إعادة التعيين",
    working: "يرجى الانتظار…",
    noAccount: "جديد في BABEL؟",
    haveAccount: "لديك حساب بالفعل؟",
    createAccount: "إنشاء حساب",
    signInInstead: "تسجيل الدخول بدلًا من ذلك",
    forgotPassword: "نسيت كلمة المرور؟",
    backToSignIn: "العودة لتسجيل الدخول",
    or: "أو تابع باستخدام",
    google: "المتابعة باستخدام Google",
    lovable: "المتابعة باستخدام Lovable",
    confirmationTitle: "تحقق من بريدك الإلكتروني",
    confirmationBody: "انقر رابط التأكيد الذي أرسلناه لإكمال إنشاء حسابك. رصيدك المجاني البالغ 60 ثانية بانتظارك.",
    resetSent: "تحقق من بريدك الإلكتروني للحصول على رابط إعادة تعيين كلمة المرور.",
    home: "العودة إلى BABEL",
  },
};

type Mode = "sign-in" | "sign-up" | "forgot";

function GoogleLogo() {
  return (
    <svg aria-hidden="true" className="size-[18px]" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const { ui, setUi } = useUiLanguage();
  const t = COPY[ui];
  const { user, loading } = useAccount();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirmedSignup, setConfirmedSignup] = useState(false);

  useEffect(() => {
    if (!loading && user) void navigate({ to: "/", replace: true });
  }, [loading, user, navigate]);

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    setError("");
    setMessage("");
    setConfirmedSignup(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) throw resetError;
        setMessage(t.resetSent);
        return;
      }

      if (mode === "sign-up") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setConfirmedSignup(true);
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
      }

      await navigate({ to: "/", replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSocial = async (provider: "google" | "lovable") => {
    setSubmitting(true);
    setError("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: `${window.location.origin}/auth`,
      });
      if (result.error) throw result.error;
      if (result.redirected) return;
      await navigate({ to: "/", replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === "sign-in" ? t.signInTitle : mode === "sign-up" ? t.signUpTitle : t.forgotTitle;
  const subtitle = mode === "sign-in" ? t.signInSub : mode === "sign-up" ? t.signUpSub : t.forgotSub;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,var(--glow),transparent_60%)]" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="group flex items-center gap-3 text-lg font-bold">
          <img src="/image.png" alt="BABEL" className="size-11 rounded-xl object-cover shadow-sm transition-transform group-hover:scale-105" />
          <span><span className="block tracking-[0.18em]">BABEL</span><span className="hidden text-[10px] font-medium tracking-wide text-muted-foreground sm:block">Every Word Connects Worlds</span></span>
        </Link>
        <Button variant="outline" size="sm" onClick={() => setUi(ui === "en" ? "ar" : "en")}>
          {ui === "en" ? "العربية" : "English"}
        </Button>
      </header>

      <main className="relative mx-auto grid max-w-md px-4 py-8 sm:py-14">
        <section className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          {confirmedSignup ? (
            <div className="text-center">
              <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <MailCheck className="size-7" />
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight">{t.confirmationTitle}</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">{t.confirmationBody}</p>
              <Button className="mt-6 w-full" variant="outline" onClick={() => switchMode("sign-in")}>
                {t.backToSignIn}
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-6 text-center">
                <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{subtitle}</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">{t.email}</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com"
                    dir="ltr"
                    className="text-left"
                  />
                </div>
                {mode !== "forgot" && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="password">{t.password}</Label>
                      {mode === "sign-in" && (
                        <button
                          type="button"
                          className="text-xs font-medium text-primary hover:underline"
                          onClick={() => switchMode("forgot")}
                        >
                          {t.forgotPassword}
                        </button>
                      )}
                    </div>
                    <Input
                      id="password"
                      type="password"
                      autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={t.passwordHint}
                      dir="ltr"
                      className="text-left"
                    />
                  </div>
                )}

                {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
                {message && <p role="status" className="rounded-xl bg-primary/10 p-3 text-sm text-primary">{message}</p>}

                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? t.working : mode === "sign-in" ? t.signIn : mode === "sign-up" ? t.signUp : t.forgot}
                </Button>
              </form>

              {mode !== "forgot" && (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    {t.or}
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <div className="space-y-3">
                    <Button
                      type="button"
                      className="h-11 w-full border font-medium shadow-none"
                      style={{ backgroundColor: "#FFFFFF", borderColor: "#747775", color: "#1F1F1F" }}
                      disabled={submitting}
                      onClick={() => void handleSocial("google")}
                    >
                      <GoogleLogo />
                      {t.google}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 w-full"
                      disabled={submitting}
                      onClick={() => void handleSocial("lovable")}
                    >
                      <LovableMark className="size-[18px]" />
                      {t.lovable}
                    </Button>
                  </div>
                </>
              )}

              <div className="mt-6 text-center text-sm text-muted-foreground">
                {mode === "forgot" ? (
                  <button type="button" className="font-medium text-primary hover:underline" onClick={() => switchMode("sign-in")}>
                    {t.backToSignIn}
                  </button>
                ) : (
                  <>
                    {mode === "sign-in" ? t.noAccount : t.haveAccount}{" "}
                    <button
                      type="button"
                      className="font-medium text-primary hover:underline"
                      onClick={() => switchMode(mode === "sign-in" ? "sign-up" : "sign-in")}
                    >
                      {mode === "sign-in" ? t.createAccount : t.signInInstead}
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </section>
        <div className="mt-5 text-center">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            {t.home}
          </Link>
        </div>
      </main>
    </div>
  );
}
