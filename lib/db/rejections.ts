import type { OutfitRejection, Weather } from "@/lib/types";
import { getDb } from "./client";

type RejectionInput = { item_ids: string[]; occasion_id: string; weather: Weather };

export async function listRejections(userId: string, limit = 60): Promise<OutfitRejection[]> {
  const { data, error } = await getDb()
    .from("outfit_rejections")
    .select("id, item_ids, occasion_id, weather, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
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
