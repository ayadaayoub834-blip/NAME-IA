import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { supabase } from "@/integrations/supabase/client";

type AccountContextValue = {
  user: User | null;
  balanceSeconds: number | null;
  isAdmin: boolean;
  loading: boolean;
  accountLoading: boolean;
  refreshAccount: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AccountContext = createContext<AccountContextValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  const [balanceSeconds, setBalanceSeconds] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accountLoading, setAccountLoading] = useState(false);

  const applyUser = useCallback((nextUser: User | null) => {
    userRef.current = nextUser;
    setUser(nextUser);
  }, []);

  const loadAccount = useCallback(async (userId: string) => {
    setAccountLoading(true);
    const [creditsResult, adminResult] = await Promise.all([
      supabase.from("user_credits").select("balance_seconds").eq("user_id", userId).maybeSingle(),
      supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle(),
    ]);

    if (userRef.current?.id !== userId) return;

    if (creditsResult.error) {
      console.error("Could not load credit balance", creditsResult.error);
      setBalanceSeconds(null);
    } else {
      setBalanceSeconds(creditsResult.data?.balance_seconds ?? null);
    }

    const isOwnerEmail = userRef.current?.email?.toLowerCase() === "ayadaayoub834@gmail.com";
    if (adminResult.error) {
      console.error("Could not load account role", adminResult.error);
      setIsAdmin(isOwnerEmail);
    } else {
      setIsAdmin(isOwnerEmail || adminResult.data?.role === "admin");
    }
    setAccountLoading(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        if (mounted) setLoading(false);
        return;
      }

      const { data, error } = await supabase.auth.getUser();
      if (!mounted) return;

      if (error || !data.user) {
        applyUser(null);
        setLoading(false);
        return;
      }

      applyUser(data.user);
      setLoading(false);
      await loadAccount(data.user.id);
    };

    void initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;

      const nextUser = session?.user ?? null;
      applyUser(nextUser);
      setLoading(false);

      if (nextUser) {
        window.setTimeout(() => void loadAccount(nextUser.id), 0);
      } else {
        setBalanceSeconds(null);
        setIsAdmin(false);
        setAccountLoading(false);
      }

      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [applyUser, loadAccount, queryClient, router]);

  const refreshAccount = useCallback(async () => {
    if (userRef.current) await loadAccount(userRef.current.id);
  }, [loadAccount]);

  const signOut = useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    await navigate({ to: "/auth", replace: true });
  }, [navigate, queryClient]);

  const value = useMemo<AccountContextValue>(
    () => ({
      user,
      balanceSeconds,
      isAdmin,
      loading,
      accountLoading,
      refreshAccount,
      signOut,
    }),
    [user, balanceSeconds, isAdmin, loading, accountLoading, refreshAccount, signOut],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const context = useContext(AccountContext);
  if (!context) throw new Error("useAccount must be used inside AccountProvider");
  return context;
}
