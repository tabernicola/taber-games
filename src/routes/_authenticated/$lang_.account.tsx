import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect } from "react";
import { AccountPage } from "@/platform/account/AccountPage";
import { getAccountCopy } from "@/platform/account/accountCopy";
import { appTranslations } from "@/platform/games/registry";
import { I18nProvider, langFromSlug } from "@/platform/i18n";
import { CookieBanner } from "@/platform/layout/CookieBanner";
import { pageMeta } from "@/platform/seo";

export const Route = createFileRoute("/_authenticated/$lang_/account")({
  beforeLoad: ({ params }) => {
    if (!langFromSlug(params.lang)) throw notFound();
  },
  head: ({ params }) => {
    const copy = getAccountCopy(params.lang);
    return {
      meta: [
        ...pageMeta({ title: `${copy.title} — The Taber Games`, description: copy.description }),
        { name: "robots", content: "noindex,nofollow" },
      ],
    };
  },
  component: AccountRoute,
});

/** Provide the same localized shell used by the public language layout. */
function AccountRoute() {
  const { lang } = Route.useParams();
  const resolved = langFromSlug(lang) ?? "es";

  useEffect(() => {
    document.documentElement.lang = resolved;
  }, [resolved]);

  return (
    <I18nProvider translations={appTranslations} lang={resolved}>
      <AccountPage />
      <CookieBanner />
    </I18nProvider>
  );
}
