import type { z } from "zod";
import type { ImportFile } from "@/lib/validation";
import { assertPhotoPathsOwned } from "./storage";
import { getDb } from "./client";

/** Everything needed to rebuild the closet and its recommendations (photos stay in Storage). */
export async function exportAll(userId: string) {
  const db = getDb();
  const [occasions, items, worn, plans, rejections] = await Promise.all([
    db.from("occasions").select("*").eq("user_id", userId).order("sort_order"),
    db.from("items").select("*").eq("user_id", userId).order("created_at"),
    db.from("outfits_worn").select("*").eq("user_id", userId).order("worn_on"),
    db.from("outfit_plans").select("*").eq("user_id", userId).order("planned_on"),
    db.from("outfit_rejections").select("*").eq("user_id", userId).order("created_at"),
  ]);
  const err = occasions.error ?? items.error ?? worn.error ?? plans.error ?? rejections.error;
  if (err) throw new Error(err.message);
  const withoutOwner = <T extends { user_id: string | null }>(rows: T[] | null) =>
    (rows ?? []).map((row) => {
      const { user_id, ...rest } = row;
      void user_id;
      return rest;
    });
  return {
    app: "closet",
    version: 1,
    exported_at: new Date().toISOString(),
    occasions: withoutOwner(occasions.data),
    items: withoutOwner(items.data),
    outfits_worn: withoutOwner(worn.data),
    outfit_plans: withoutOwner(plans.data),
    outfit_rejections: withoutOwner(rejections.data),
  };
}

export type ImportCounts = { occasions: number; itemsAdded: number; itemsUpdated: number; itemsSkipped: number; outfits: number; plans: number; rejections: number };

function writeFailure(section: string, error: { message: string }): Error {
  return new Error(
    `Import stopped while saving ${section}. Some earlier records may already be saved; retrying the same file is safe. ${error.message}`,
  );
}

/**
 * Merges a backup into the database. Nothing is deleted. Ownership and all
 * cross-account ID conflicts are checked before the first write.
 */
export async function importAll(userId: string, data: z.output<typeof ImportFile>): Promise<ImportCounts> {
  const db = getDb();
  const counts: ImportCounts = { occasions: 0, itemsAdded: 0, itemsUpdated: 0, itemsSkipped: 0, outfits: 0, plans: 0, rejections: 0 };
  const occasions = data.occasions ?? [];
  const items = data.items ?? [];
  const outfits = data.outfits_worn ?? [];
  const plans = data.outfit_plans ?? [];
  const rejections = data.outfit_rejections ?? [];
  const distinct = (ids: string[]) => new Set(ids).size === ids.length;
  const occasionIds = occasions.map((occasion) => occasion.id);
  const itemIds = items.flatMap((item) => item.id ? [item.id] : []);
  const outfitIds = outfits.map((outfit) => outfit.id);
  const rejectionIds = rejections.map((rejection) => rejection.id);
  const planDates = plans.map((plan) => plan.planned_on);
  if (!distinct(occasionIds) || !distinct(itemIds) || !distinct(outfitIds) || !distinct(rejectionIds) || !distinct(planDates)) {
    throw new Error("This backup contains duplicate record ids or planned dates. No changes were imported.");
  }

  const [occasionConflicts, itemConflicts, outfitConflicts, rejectionConflicts] = await Promise.all([
    occasionIds.length ? db.from("occasions").select("id, user_id").in("id", occasionIds) : Promise.resolve({ data: [], error: null }),
    itemIds.length ? db.from("items").select("id, user_id").in("id", itemIds) : Promise.resolve({ data: [], error: null }),
    outfitIds.length ? db.from("outfits_worn").select("id, user_id").in("id", outfitIds) : Promise.resolve({ data: [], error: null }),
    rejectionIds.length ? db.from("outfit_rejections").select("id, user_id").in("id", rejectionIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const preflightError = occasionConflicts.error ?? itemConflicts.error ?? outfitConflicts.error ?? rejectionConflicts.error;
  if (preflightError) throw new Error(`Couldn't check backup ownership: ${preflightError.message}`);
  const occasionConflictRows = occasionConflicts.data ?? [];
  const itemConflictRows = itemConflicts.data ?? [];
  const outfitConflictRows = outfitConflicts.data ?? [];
  const rejectionConflictRows = rejectionConflicts.data ?? [];
  if (occasionConflictRows.some((row) => row.user_id !== userId)) {
    throw new Error("This backup contains an occasion id used by another account. No changes were imported.");
  }
  if (itemConflictRows.some((row) => row.user_id !== userId)) {
    throw new Error("This backup contains an item id used by another account. No changes were imported.");
  }
  if (outfitConflictRows.some((row) => row.user_id !== userId)) {
    throw new Error("This backup contains a history id used by another account. No changes were imported.");
  }
  if (rejectionConflictRows.some((row) => row.user_id !== userId)) {
    throw new Error("This backup contains a feedback id used by another account. No changes were imported.");
  }

  await assertPhotoPathsOwned(userId, items.flatMap((item) => item.photo_path ? [item.photo_path] : []));
  const referencedItemIds = [...new Set([
    ...outfits.flatMap((outfit) => outfit.item_ids),
    ...plans.flatMap((plan) => plan.item_ids),
    ...rejections.flatMap((rejection) => rejection.item_ids),
  ])];
  if (referencedItemIds.length) {
    const { data: linkedItems, error } = await db
      .from("items")
      .select("id, user_id")
      .in("id", referencedItemIds);
    if (error) throw new Error(`Couldn't verify outfit items: ${error.message}`);
    const linkedIds = new Set(
      linkedItems.filter((item) => item.user_id === userId).map((item) => item.id),
    );
    for (const id of referencedItemIds) {
      if (!linkedIds.has(id) && !itemIds.includes(id)) {
        throw new Error("This backup refers to clothes that aren't in your account. No changes were imported.");
      }
    }
  }

  const [{ data: ownedOccasions, error: ownedOccasionsError }, { data: ownedItems, error: ownedItemsError }] =
    await Promise.all([
      db.from("occasions").select("id").eq("user_id", userId),
      db.from("items").select("id, name").eq("user_id", userId),
    ]);
  if (ownedOccasionsError || ownedItemsError) {
    throw new Error(`Couldn't prepare backup import: ${(ownedOccasionsError ?? ownedItemsError)?.message}`);
  }
  const existingOccasionIds = new Set(ownedOccasions.map((row) => row.id));
  const existingItemIds = new Set(ownedItems.map((row) => row.id));
  const names = new Set(ownedItems.map((row) => row.name.toLowerCase()));
  for (const plan of plans) {
    if (!existingOccasionIds.has(plan.occasion_id) && !occasionIds.includes(plan.occasion_id)) {
      throw new Error("This backup contains a planned outfit for an occasion that isn't in your account. No changes were imported.");
    }
    for (const rejection of rejections) {
      if (!existingOccasionIds.has(rejection.occasion_id) && !occasionIds.includes(rejection.occasion_id)) {
        throw new Error("This backup contains feedback for an occasion that isn't in your account. No changes were imported.");
      }
    }
  }
  const newItemsWithoutId = items.filter((item) => {
    if (item.id || names.has(item.name.toLowerCase())) return false;
    names.add(item.name.toLowerCase());
    return true;
  });
  counts.itemsSkipped = items.filter((item) => !item.id && !newItemsWithoutId.includes(item)).length;

  for (const occasion of occasions) {
    if (existingOccasionIds.has(occasion.id)) {
      const { id, ...fields } = occasion;
      const { data, error } = await db
        .from("occasions")
        .update(fields)
        .eq("id", id)
        .eq("user_id", userId)
        .select("id");
      if (error) throw writeFailure("occasions", error);
      if (!data.length) throw writeFailure("occasions", { message: "An occasion changed during import. Please retry." });
    } else {
      const { error } = await db.from("occasions").insert({ ...occasion, user_id: userId });
      if (error) throw writeFailure("occasions", error);
    }
  }
  counts.occasions = occasions.length;

  for (const item of items.filter((record): record is typeof record & { id: string } => Boolean(record.id))) {
    if (existingItemIds.has(item.id!)) {
      const { id, ...fields } = item;
      const { data, error } = await db
        .from("items")
        .update({ ...fields, user_id: userId })
        .eq("id", id!)
        .eq("user_id", userId)
        .select("id");
      if (error) throw writeFailure("items", error);
      if (!data.length) throw writeFailure("items", { message: "A closet item changed during import. Please retry." });
      counts.itemsUpdated++;
    } else {
      const { error } = await db.from("items").insert({ ...item, user_id: userId });
      if (error) throw writeFailure("items", error);
      counts.itemsAdded++;
    }
  }
  if (newItemsWithoutId.length) {
    const { error } = await db.from("items").insert(newItemsWithoutId.map((item) => ({ ...item, user_id: userId })));
    if (error) throw writeFailure("items", error);
    counts.itemsAdded += newItemsWithoutId.length;
  }

  for (const outfit of outfits) {
    const row = {
      ...outfit,
      user_id: userId,
      occasion_id:
        outfit.occasion_id && (existingOccasionIds.has(outfit.occasion_id) || occasionIds.includes(outfit.occasion_id))
          ? outfit.occasion_id
          : null,
    };
    if (outfitConflictRows.some((existing) => existing.id === outfit.id)) {
      const { id, ...fields } = row;
      const { data, error } = await db
        .from("outfits_worn")
        .update(fields)
        .eq("id", id!)
        .eq("user_id", userId)
        .select("id");
      if (error) throw writeFailure("history", error);
      if (!data.length) throw writeFailure("history", { message: "An outfit changed during import. Please retry." });
    } else {
      const { error } = await db.from("outfits_worn").insert(row);
      if (error) throw writeFailure("history", error);
    }
  }
  counts.outfits = outfits.length;

  for (const plan of plans) {
    const row = { ...plan, user_id: userId };
    const { error } = await db
      .from("outfit_plans")
      .upsert(row, { onConflict: "user_id,planned_on" });
    if (error) throw writeFailure("planned outfits", error);
  }
  counts.plans = plans.length;

  for (const rejection of rejections) {
    const row = { ...rejection, user_id: userId };
    const { error } = await db.from("outfit_rejections").upsert(row, { onConflict: "id" });
    if (error) throw writeFailure("outfit feedback", error);
  }
  counts.rejections = rejections.length;

  return counts;
}
