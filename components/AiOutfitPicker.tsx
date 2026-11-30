"use client";

import { useState } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import OutfitCards from "@/components/OutfitCards";
import { aiApi } from "@/lib/client/api";
import type { SuggestionView } from "@/lib/suggestions";
import type { Weather } from "@/lib/types";

export default function AiOutfitPicker({
  outfits,
  occasionId,
  weather,
  anchorId,
  aiEnabled,
  aiReason,
}: {
  outfits: SuggestionView[];
  occasionId: string;
  weather: Weather;
  anchorId: string | null;
  aiEnabled: boolean;
  aiReason: string | null;
}) {
  const [picked, setPicked] = useState<{ outfit: SuggestionView; reason: string } | null>(null);
  const [rejectedKeys, setRejectedKeys] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remainingOutfits = outfits.filter((outfit) => !rejectedKeys.has(outfitKey(outfit)));

  async function choose() {
    setBusy(true);
    setError(null);
    try {
      setPicked(await aiApi.chooseOutfit({ occasion_id: occasionId, weather, anchor_id: anchorId }));
    } catch (e) {
      setError((e as Error).message || "The AI couldn't choose an outfit. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={choose}
        disabled={!aiEnabled || busy}
        className="inline-flex min-h-11 items-center justify-center gap-2 self-end rounded-full bg-amber-800 px-4 text-sm font-semibold text-white hover:bg-amber-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 disabled:opacity-50 dark:bg-amber-300 dark:text-neutral-950 dark:hover:bg-amber-200 dark:focus-visible:outline-amber-300"
      >
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
        {busy ? "AI is picking…" : picked ? "Choose another with AI" : "Choose for me with AI"}
      </button>

      <p className="text-right text-xs text-neutral-500 dark:text-neutral-400">
        AI sees item details, your preferences and feedback, not photos.
        {!aiEnabled && ` ${aiReason ?? "Turn AI on in Settings to use this."}`}
      </p>
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      {picked ? (
        <>
          <div className="rounded-xl bg-amber-50 px-4 py-3 dark:bg-amber-950/40">
            <p className="text-sm font-semibold">AI picked this</p>
            <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">{picked.reason}</p>
            <button type="button" onClick={() => setPicked(null)} className="mt-2 min-h-11 text-sm font-semibold underline">
              Back to all 3 picks
            </button>
          </div>
          <OutfitCards
            key="ai-pick"
            outfits={[picked.outfit]}
            occasionId={occasionId}
            weather={weather}
            singlePick
            badgeLabel="AI's pick"
            onNotThis={(outfit) => {
              setRejectedKeys((prev) => new Set(prev).add(outfitKey(outfit)));
              setPicked(null);
            }}
          />
        </>
      ) : (
        <OutfitCards key="suggestions" outfits={remainingOutfits} occasionId={occasionId} weather={weather} />
      )}
    </div>
  );
}

function outfitKey(outfit: SuggestionView): string {
  return [...outfit.itemIds].sort().join("|");
}
