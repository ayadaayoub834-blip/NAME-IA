import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Gauge, Infinity as InfinityIcon, LogOut, Settings2, Sparkles, UserRound } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAccount } from "@/hooks/use-account";
import type { UiLanguage } from "@/hooks/use-ui-language";

const COPY = {
  en: {
    login: "Log in",
    getStarted: "Sign up free",
    upgrade: "Upgrade",
    seconds: "sec",
    unlimited: "Unlimited",
    admin: "Admin",
    account: "Account",
    signOut: "Sign out",
    signOutError: "Could not sign out. Please try again.",
  },
  ar: {
    login: "تسجيل الدخول",
    getStarted: "إنشاء حساب مجاني",
    upgrade: "ترقية",
    seconds: "ث",
    unlimited: "غير محدود",
    admin: "مدير",
    account: "الحساب",
    signOut: "تسجيل الخروج",
    signOutError: "تعذر تسجيل الخروج. حاول مرة أخرى.",
  },
};

export function AppHeader({
  ui,
  onUiChange,
  onUpgrade,
  onAdmin,
}: {
  ui: UiLanguage;
  onUiChange: (language: UiLanguage) => void;
  onUpgrade: () => void;
  onAdmin: () => void;
}) {
  const t = COPY[ui];
  const { user, balanceSeconds, isAdmin, loading, accountLoading, signOut } = useAccount();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      console.error(error);
      toast.error(t.signOutError);
      setSigningOut(false);
    }
  };

  return (
    <header className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
      <Link to="/" className="group flex min-w-0 items-center gap-3" aria-label="BABEL home">
        <img src="/image.png" alt="BABEL" className="size-11 rounded-xl object-cover shadow-sm transition-transform group-hover:scale-105" />
        <span className="min-w-0">
          <span className="block text-lg font-black tracking-[0.18em]">BABEL</span>
          <span className="hidden text-[10px] font-medium tracking-wide text-muted-foreground sm:block">Every Word Connects Worlds</span>
        </span>
      </Link>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {user && (
          <div className="inline-flex h-8 items-center gap-1.5 rounded-full border bg-card px-3 text-xs font-semibold" aria-live="polite" aria-label={isAdmin ? t.unlimited : `${balanceSeconds ?? 0} ${t.seconds}`}>
            {isAdmin ? <InfinityIcon className="size-4 text-primary" /> : <Gauge className="size-4 text-primary" />}
            <span>{isAdmin ? t.unlimited : accountLoading && balanceSeconds === null ? "…" : `${balanceSeconds ?? 0} ${t.seconds}`}</span>
            {isAdmin && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-primary">{t.admin}</span>}
          </div>
        )}
        {user && !isAdmin && <Button size="sm" onClick={onUpgrade}><Sparkles className="size-3.5" />{t.upgrade}</Button>}
        {user && isAdmin && <Button size="sm" variant="outline" onClick={onAdmin}><Settings2 className="size-3.5" />{t.admin}</Button>}
        <Button variant="outline" size="sm" onClick={() => onUiChange(ui === "en" ? "ar" : "en")} aria-label={ui === "en" ? "Switch to Arabic" : "Switch to English"}>
          {ui === "en" ? "العربية" : "English"}
        </Button>
        {!loading && !user && (
          <>
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link to="/auth">{t.login}</Link></Button>
            <Button asChild size="sm"><Link to="/auth">{t.getStarted}</Link></Button>
          </>
        )}
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="sm" aria-label={t.account}><UserRound className="size-4" /><span className="hidden max-w-40 truncate md:inline">{user.email}</span><ChevronDown className="size-3.5" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal"><span className="block truncate text-sm font-medium">{user.email}</span>{isAdmin && <span className="mt-1 block text-xs text-primary">{t.admin}</span>}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled={signingOut} onClick={() => void handleSignOut()}><LogOut className="size-4" />{t.signOut}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
