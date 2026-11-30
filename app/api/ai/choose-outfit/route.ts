import { NextResponse } from "next/server";
import { AiError, aiStatus } from "@/lib/ai/client";
import { chooseOutfitWithAi } from "@/lib/ai/features";
import { listItems } from "@/lib/db/items";
import { listOccasions } from "@/lib/db/occasions";
import { listWorn } from "@/lib/db/outfits";
import { listRejections } from "@/lib/db/rejections";
import { getProfile } from "@/lib/db/profiles";
import { jsonError, requireLogin } from "@/lib/session";
import { getSuggestions } from "@/lib/suggestions";
import { summarizeRatingFeedback, summarizeRejectionFeedback } from "@/lib/engine/rating-feedback";
import type { Item } from "@/lib/types";
import { firstIssue } from "@/lib/validation";
import { z } from "zod";

export const maxDuration = 60;

const Body = z.object({
  occasion_id: z.string().min(1).max(40),
  weather: z.enum(["hot", "warm", "mild", "cold"]),
  anchor_id: z.uuid().nullable(),
}).strict();

export async function POST(req: Request) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;

  const status = await aiStatus();
  if (!status.enabled) return NextResponse.json({ error: `AI is off. ${status.reason}`, ai_off: true }, { status: 503 });

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  try {
    const [items, occasions, profile, history, rejections] = await Promise.all([
      listItems(auth.userId),
      listOccasions(auth.userId),
      getProfile(auth.userId),
      listWorn(auth.userId, 60),
      listRejections(auth.userId, 60, {
        occasion_id: parsed.data.occasion_id,
        weather: parsed.data.weather,
      }),
    ]);
    const occasion = occasions.find((entry) => entry.id === parsed.data.occasion_id);
    if (!occasion) return jsonError("Unknown occasion", 404);

    const preferences = {
      favoriteColors: profile?.favorite_colors ?? [],
      preferredFits: profile?.preferred_fits ?? [],
      avoidedItemIds: profile?.avoid_item_ids ?? [],
      avoidedSubtypes: profile?.avoid_subtypes ?? [],
    };
    const suggestions = await getSuggestions({
      userId: auth.userId,
      items,
      occasion,
      weather: parsed.data.weather,
      anchorId: parsed.data.anchor_id,
      limit: 6,
      preferences,
      history: history.map((entry) => ({ item_ids: entry.item_ids, rating: entry.rating })),
      rejections,
    });
    if (suggestions.outfits.length === 0) {
      return jsonError(suggestions.emptyReason ?? "No outfits fit this occasion and weather.", 422);
    }

    const itemsById = new Map(items.map((item) => [item.id, item]));
    const candidates = suggestions.outfits.map((outfit, index) => ({
      id: `outfit_${index + 1}`,
      pieces: outfit.itemIds.flatMap((id) => {
        const item = itemsById.get(id);
        return item ? [candidatePiece(item)] : [];
      }),
    }));
    const choice = await chooseOutfitWithAi({
      candidates,
      occasion,
      weather: parsed.data.weather,
      preferences: {
        favoriteColors: preferences.favoriteColors,
        preferredFits: preferences.preferredFits,
      },
      ratingFeedback: summarizeRatingFeedback(
        history.map((entry) => ({ item_ids: entry.item_ids, rating: entry.rating })),
        items,
      ),
      rejectionFeedback: summarizeRejectionFeedback(
        rejections.filter((entry) => entry.occasion_id === occasion.id && entry.weather === parsed.data.weather),
        items,
      ),
    });
    const index = candidates.findIndex((candidate) => candidate.id === choice.candidateId);
    if (index < 0) throw new Error("The AI selected an unknown outfit");
    return NextResponse.json({ outfit: suggestions.outfits[index], reason: choice.reason });
  } catch (e) {
    if (e instanceof AiError) return jsonError(e.message, e.status);
    return jsonError((e as Error).message || "The AI couldn't choose an outfit. Try again.", 500);
  }
}

function candidatePiece(item: Item): {
  name: string;
  category: Item["category"];
  subtype: string;
  color: Item["color"];
  fit: Item["fit"];
  formality: number;
  warmth: number;
  flags: string[];
} {
  return {
    name: item.name,
    category: item.category,
    subtype: item.subtype,
    color: item.color,
    fit: item.fit,
    formality: item.formality,
    warmth: item.warmth,
    flags: item.flags,
  };
}
