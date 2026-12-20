import { Link } from "@tanstack/react-router";
import { SiteHeader } from "@/platform/layout/SiteHeader";
import { GameFooter } from "@/platform/layout/GameFooter";
import { useI18n } from "@/platform/i18n";
import { unlockAudio } from "../logic/audio";
import { Flame, Play, ShieldAlert } from "lucide-react";

export function LandingPage() {
  const { t, slug } = useI18n();
  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      <SiteHeader />

      <main className="mx-auto max-w-4xl px-4 pb-24 pt-8">
        {/* Hero Section */}
        <header className="flex flex-col items-center text-center">
          <div className="relative mb-2">
            <div
              aria-hidden
              className="absolute -inset-4 rounded-3xl bg-amber-600/30 blur-2xl filter"
            />
            <img
              src="/tabernicle-cubicle/taber-v2.png"
              alt="Tabernicle Cubicle"
              className="relative h-48 w-auto rounded-2xl object-contain drop-shadow-[0_10px_30px_rgba(255,140,0,0.5)] sm:h-56"
            />
          </div>

          <span className="mt-4 rounded-full border border-amber-500/40 bg-amber-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-widest text-amber-400">
            {t("home.card.tabernicle.tag")}
          </span>

          <h1
            className="mt-3 text-3xl font-black tracking-wider text-amber-400 sm:text-5xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Tabernicle Cubicle
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
            {t("tabernicle.desc")}
          </p>

          {/* Big Play Button */}
          <Link
            to="/$lang/tabernicle-cubicle/play"
            params={{ lang: slug }}
            search={{ stage: undefined }}
            onClick={() => unlockAudio()}
            className="group mt-6 flex items-center gap-3 rounded-2xl border-2 border-amber-500 bg-amber-600 px-8 py-3.5 text-base font-black uppercase tracking-wider text-white shadow-xl shadow-amber-950/60 transition-all hover:bg-amber-500 hover:shadow-amber-600/40 active:scale-95"
          >
            <Play className="h-5 w-5 fill-current transition-transform group-hover:scale-110" />
            <span>{t("tabernicle.playNow")}</span>
          </Link>
        </header>

        {/* Rules & Controls Cards */}
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          {/* Rules */}
          <section className="rounded-2xl border border-amber-900/40 bg-stone-900/60 p-5">
            <div className="mb-3 flex items-center gap-2 text-amber-400">
              <Flame className="h-5 w-5" />
              <h2
                className="text-sm font-bold uppercase tracking-wider"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {t("tabernicle.rules.title")}
              </h2>
            </div>
            <ul className="space-y-2.5 text-xs text-stone-300">
              <li className="flex items-start gap-2">
                <span className="text-amber-500">1.</span>
                <span>{t("tabernicle.rule1")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-amber-500">2.</span>
                <span>{t("tabernicle.rule2")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-amber-500">3.</span>
                <span>{t("tabernicle.rule3")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-amber-500">4.</span>
                <span>{t("tabernicle.rule4")}</span>
              </li>
            </ul>
          </section>

          {/* Controls */}
          <section className="rounded-2xl border border-amber-900/40 bg-stone-900/60 p-5">
            <div className="mb-3 flex items-center gap-2 text-amber-400">
              <ShieldAlert className="h-5 w-5" />
              <h2
                className="text-sm font-bold uppercase tracking-wider"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {t("tabernicle.controls.title")}
              </h2>
            </div>
            <ul className="space-y-2.5 text-xs text-stone-300">
              <li className="flex items-start gap-2">
                <span className="font-bold text-amber-400">•</span>
                <span>{t("tabernicle.controls.move")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-amber-400">•</span>
                <span>{t("tabernicle.controls.fire")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-amber-400">•</span>
                <span>{t("tabernicle.controls.club")}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold text-amber-400">•</span>
                <span>{t("tabernicle.controls.mobile")}</span>
              </li>
            </ul>
          </section>
        </div>

        <GameFooter basedOn="Tabernicle Cubicle: inspirado en Kickle Cubicle (Irem, 1988) con mecánica invertida de fuego y lava." />
      </main>
    </div>
  );
}
