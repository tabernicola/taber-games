import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { detectLangSlug, langFromSlug, type LangSlug } from "@/platform/i18n";

/** Resolve the localized sign-in route from the requested account URL. */
function languageFromPath(pathname: string): LangSlug {
  const segment = pathname.split("/")[1];
  const lang = langFromSlug(segment);
  return lang ? (segment as LangSlug) : detectLangSlug();
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      throw redirect({
        to: "/$lang/auth",
        params: { lang: languageFromPath(location.pathname) },
        search: { redirect: location.href },
      });
    }
  },
  component: () => <Outlet />,
});
