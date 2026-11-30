import type { OutfitRejection, Weather } from "@/lib/types";
import { getDb } from "./client";

type RejectionInput = { item_ids: string[]; occasion_id: string; weather: Weather };
type RejectionContext = Pick<RejectionInput, "occasion_id" | "weather">;

export async function listRejections(
  userId: string,
  limit = 60,
  context?: RejectionContext,
): Promise<OutfitRejection[]> {
  const query = getDb()
    .from("outfit_rejections")
    .select("id, item_ids, occasion_id, weather, created_at")
    .eq("user_id", userId);
  const scopedQuery = context
    ? query.eq("occasion_id", context.occasion_id).eq("weather", context.weather)
    : query;
  const { data, error } = await scopedQuery.order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`Couldn't load rejected outfits: ${error.message}`);
  return data ?? [];
}

export async function recordRejection(userId: string, input: RejectionInput): Promise<OutfitRejection> {
  const { data, error } = await getDb()
    .from("outfit_rejections")
    .insert({ ...input, user_id: userId })
    .select("id, item_ids, occasion_id, weather, created_at")
    .single();
  if (error) throw new Error(`Couldn't save outfit feedback: ${error.message}`);
  return data;
}
