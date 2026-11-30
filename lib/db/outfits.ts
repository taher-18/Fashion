import type { OutfitWorn, Weather } from "@/lib/types";
import { getDb } from "./client";

/** Newest first. */
export async function listWorn(userId: string, limit = 60): Promise<OutfitWorn[]> {
  const { data, error } = await getDb()
    .from("outfits_worn")
    .select("*")
    .eq("user_id", userId)
    .order("worn_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data as OutfitWorn[];
}

/** Today's date in Cairo (YYYY-MM-DD). The DB default is UTC, which is a day behind after local midnight. */
export function cairoToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export async function createWorn(
  userId: string,
  input: {
    item_ids: string[];
    occasion_id: string | null;
    weather: Weather | null;
  },
): Promise<OutfitWorn> {
  const db = getDb();
  const itemIds = [...new Set(input.item_ids)];
  const { data: items, error: itemError } = await db
    .from("items")
    .select("id")
    .eq("user_id", userId)
    .in("id", itemIds);
  if (itemError) throw new Error(itemError.message);
  if (items.length !== itemIds.length) throw new Error("One or more outfit items aren't in your closet");
  if (input.occasion_id) {
    const { data: occasion, error: occasionError } = await db
      .from("occasions")
      .select("id")
      .eq("user_id", userId)
      .eq("id", input.occasion_id)
      .maybeSingle();
    if (occasionError) throw new Error(occasionError.message);
    if (!occasion) throw new Error("That occasion isn't in your account");
  }
  const { data, error } = await getDb()
    .from("outfits_worn")
    .insert({ ...input, item_ids: itemIds, user_id: userId, worn_on: cairoToday() })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as OutfitWorn;
}

export async function rateWorn(userId: string, id: string, rating: -1 | 0 | 1): Promise<OutfitWorn | null> {
  const { data, error } = await getDb()
    .from("outfits_worn")
    .update({ rating })
    .eq("user_id", userId)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as OutfitWorn | null) ?? null;
}
