import { useSearch } from "@tanstack/react-router";
import { TabernicleGame } from "../components/TabernicleGame";
import { useI18n } from "@/platform/i18n";
import { FullscreenButton } from "@/components/FullscreenButton";

export function PlayPage() {
  const { slug } = useI18n();
  // Safe search param extraction if passed
  let requestedStage = 0;
  try {
    const search = useSearch({ strict: false }) as { stage?: number };
    if (search?.stage && typeof search.stage === "number") {
      requestedStage = Math.max(0, search.stage - 1);
    }
  } catch {
    requestedStage = 0;
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      <main className="tabernicle-play mx-auto max-w-5xl sm:px-4 sm:pb-16 sm:pt-4">
        {/* Game Canvas Container */}
        <TabernicleGame lang={slug} initialLevel={requestedStage} />
      </main>
      <FullscreenButton />
    </div>
  );
}
