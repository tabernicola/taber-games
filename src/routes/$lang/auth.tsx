import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SiteHeader } from "@/platform/layout/SiteHeader";
import { useI18n } from "@/platform/i18n";
import { pageMeta } from "@/platform/seo";
import { useAuth } from "@/platform/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { safeReturnPath } from "@/platform/account/accountRules";

const AUTH_RETURN_KEY = "taber-auth-return";

export const Route = createFileRoute("/$lang/auth")({
  validateSearch: (search) => {
    const destination = safeReturnPath(search.redirect);
    return destination ? { redirect: destination } : {};
  },
  head: () => ({
    meta: pageMeta({
      title: "Sign in — The Taber Games",
      description:
        "Sign in to The Taber Games to save your progress and continue your games later.",
    }),
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t, slug } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const stored = safeReturnPath(window.sessionStorage.getItem(AUTH_RETURN_KEY));
    const destination = safeReturnPath(search.redirect) ?? stored ?? `/${slug}/eternity-ii`;
    window.sessionStorage.removeItem(AUTH_RETURN_KEY);
    void navigate({ to: destination, replace: true });
  }, [user, navigate, slug, search.redirect]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setError(error.message);
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) setError(error.message);
        else if (!data.session) setMessage(t("auth.checkEmail"));
      }
    } catch (err) {
      console.error("Auth request failed:", err);
      setError(err instanceof Error ? err.message : t("auth.error"));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    try {
      const destination = safeReturnPath(search.redirect);
      if (destination) window.sessionStorage.setItem(AUTH_RETURN_KEY, destination);
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/${slug}/auth`,
      });
      if (result.error) setError(String(result.error));
    } catch (err) {
      console.error("Google sign-in failed:", err);
      setError(err instanceof Error ? err.message : t("auth.error"));
    }
  };

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-md px-4 pb-24 pt-12">
        <h1
          className="text-center text-2xl tracking-widest text-neon-pink text-glow-pink"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {t("auth.title")}
        </h1>
        <p className="mt-3 text-center text-sm text-muted-foreground">{t("auth.desc")}</p>

        <button
          onClick={google}
          className="mt-8 w-full rounded-lg border border-neon-cyan bg-neon-cyan/10 px-4 py-2.5 text-sm font-semibold text-neon-cyan transition-colors hover:bg-neon-cyan/20"
        >
          {t("auth.google")}
        </button>

        <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          {t("auth.or")}
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={submit} className="space-y-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("auth.email")}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-neon-pink"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("auth.password")}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-neon-pink"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg border border-neon-pink bg-neon-pink/15 px-4 py-2.5 text-sm font-semibold text-neon-pink transition-colors hover:bg-neon-pink/25 disabled:opacity-50"
          >
            {mode === "in" ? t("auth.signIn") : t("auth.signUp")}
          </button>
        </form>

        {error && <p className="mt-4 text-center text-sm text-destructive">{error}</p>}
        {message && <p className="mt-4 text-center text-sm text-neon-cyan">{message}</p>}

        <button
          onClick={() => setMode((m) => (m === "in" ? "up" : "in"))}
          className="mt-6 w-full text-center text-xs text-muted-foreground hover:text-neon-pink"
        >
          {mode === "in" ? t("auth.toggleSignUp") : t("auth.toggleSignIn")}
        </button>
      </main>
    </div>
  );
}
