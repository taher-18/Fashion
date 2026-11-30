import type { OutfitPlan, Weather } from "@/lib/types";
import { getDb } from "./client";

export class PlanValidationError extends Error {}

export async function listPlans(userId: string, from: string, through: string): Promise<OutfitPlan[]> {
  const { data, error } = await getDb()
    .from("outfit_plans")
    .select("id, planned_on, item_ids, occasion_id, weather, created_at")
    .eq("user_id", userId)
    .gte("planned_on", from)
    .lte("planned_on", through)
    .order("planned_on", { ascending: true });
  if (error) throw new Error(`Couldn't load planned outfits: ${error.message}`);
  return data as OutfitPlan[];
}

export async function savePlan(
  userId: string,
  input: { planned_on: string; item_ids: string[]; occasion_id: string; weather: Weather },
): Promise<OutfitPlan> {
  const db = getDb();
  const itemIds = [...new Set(input.item_ids)];
  const { data: items, error: itemError } = await db
    .from("items")
    .select("id, in_wash, category")
    .eq("user_id", userId)
    .in("id", itemIds);
  if (itemError) throw new Error(`Couldn't check outfit pieces: ${itemError.message}`);
  if (items.length !== itemIds.length) throw new PlanValidationError("One or more outfit pieces aren't in your closet");
  if (items.some((item) => item.in_wash)) throw new PlanValidationError("One or more outfit pieces are in the wash");
  if (!items.some((item) => item.category === "base") || !items.some((item) => item.category === "pants") || !items.some((item) => item.category === "shoes")) {
    throw new PlanValidationError("Every planned outfit needs a top, pants, and shoes");
  }
  const slottedCategories = items.map((item) => item.category).filter((category) => category !== "accessory");
  if (new Set(slottedCategories).size !== slottedCategories.length) {
    throw new PlanValidationError("Choose no more than one piece for each clothing slot");
  }

  const { data: occasion, error: occasionError } = await db
    .from("occasions")
    .select("id")
    .eq("user_id", userId)
    .eq("id", input.occasion_id)
    .maybeSingle();
  if (occasionError) throw new Error(`Couldn't check the occasion: ${occasionError.message}`);
  if (!occasion) throw new PlanValidationError("That occasion isn't in your account");

  const { data, error } = await db
    .from("outfit_plans")
    .upsert(
      { ...input, item_ids: itemIds, user_id: userId },
      { onConflict: "user_id,planned_on" },
    )
    .select("id, planned_on, item_ids, occasion_id, weather, created_at")
    .single();
  if (error) throw new Error(`Couldn't save the planned outfit: ${error.message}`);
  return data as OutfitPlan;
}

export async function removePlan(userId: string, plannedOn: string): Promise<void> {
  const { error } = await getDb()
    .from("outfit_plans")
    .delete()
    .eq("user_id", userId)
    .eq("planned_on", plannedOn);
  if (error) throw new Error(`Couldn't remove the planned outfit: ${error.message}`);
}
