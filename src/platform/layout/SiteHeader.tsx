import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { UserRound } from "lucide-react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useI18n } from "@/platform/i18n";
import { useAuth } from "@/platform/hooks/useAuth";
import { useIsAdmin } from "@/platform/hooks/useIsAdmin";
import { useProfile } from "@/platform/account/useProfile";
import { getAccountCopy } from "@/platform/account/accountCopy";
import { supabase } from "@/integrations/supabase/client";

export function SiteHeader() {
  const { t, slug } = useI18n();
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();
  const { displayName } = useProfile(user);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  /** Clear cached private data before ending the session and returning to sign-in. */
  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) console.error("Sign out failed:", error);
    await navigate({ to: "/$lang/auth", params: { lang: slug }, replace: true });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/$lang" params={{ lang: slug }} className="flex items-center gap-2">
          <img src="/logo-large.png" alt="The Taber Games" className="h-36 w-36 object-contain" />
        </Link>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <Link
              to="/$lang/admin"
              params={{ lang: slug }}
              className="text-xs text-muted-foreground transition-colors hover:text-neon-pink"
            >
              Admin
            </Link>
          )}
          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/$lang/account"
                params={{ lang: slug }}
                aria-label={getAccountCopy(slug).title}
                className="flex max-w-40 items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-neon-pink"
              >
                <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{displayName}</span>
              </Link>
              <button
                onClick={() => void signOut()}
                className="text-xs text-muted-foreground transition-colors hover:text-neon-pink"
              >
                {t("auth.signOut")}
              </button>
            </div>
          ) : (
            <Link
              to="/$lang/auth"
              params={{ lang: slug }}
              className="text-xs text-muted-foreground transition-colors hover:text-neon-pink"
            >
              {t("auth.signIn")}
            </Link>
          )}
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
