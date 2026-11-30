import { NextResponse } from "next/server";
import { listItems } from "@/lib/db/items";
import { listOccasions } from "@/lib/db/occasions";
import { getProfile } from "@/lib/db/profiles";
import { jsonError, requireLogin } from "@/lib/session";
import { getSuggestions } from "@/lib/suggestions";
import { SuggestBody, firstIssue } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  const parsed = SuggestBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);
  const { occasion_id, weather, anchor_id, limit } = parsed.data;
  try {
    const [items, occasions, profile] = await Promise.all([
      listItems(auth.userId),
      listOccasions(auth.userId),
      getProfile(auth.userId),
    ]);
    const occasion = occasions.find((o) => o.id === occasion_id);
    if (!occasion) return jsonError("Unknown occasion", 404);
    return NextResponse.json(await getSuggestions({
      userId: auth.userId,
      items,
      occasion,
      weather,
      anchorId: anchor_id,
      limit,
      preferences: profile ? {
        favoriteColors: profile.favorite_colors,
        preferredFits: profile.preferred_fits,
        avoidedItemIds: profile.avoid_item_ids,
        avoidedSubtypes: profile.avoid_subtypes,
      } : undefined,
    }));
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }
}
