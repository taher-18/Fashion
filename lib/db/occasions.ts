import { randomUUID } from "node:crypto";
import type { Occasion } from "@/lib/types";
import { SEED_OCCASIONS } from "@/lib/seed-occasions";
import { getDb } from "./client";

export async function listOccasions(userId: string): Promise<Occasion[]> {
  const { data, error } = await getDb()
    .from("occasions")
    .select("*")
    .eq("user_id", userId)
    .order("sort_order")
    .order("label");
  if (error) throw new Error(error.message);
  return (data as Occasion[]).map((o) => ({ ...o, target_formality: Number(o.target_formality) }));
}

export async function seedOccasionsForUser(userId: string): Promise<void> {
  const { data: legacy, error: legacyError } = await getDb()
    .from("occasions")
    .select("id")
    .is("user_id", null)
    .limit(1);
  if (legacyError) throw new Error(`Couldn't check for existing occasions: ${legacyError.message}`);
  if (legacy.length) return;

  const rows = SEED_OCCASIONS.map((occasion) => ({
    ...occasion,
    id: randomUUID().replaceAll("-", ""),
    user_id: userId,
  }));
  const { error } = await getDb().from("occasions").insert(rows);
  if (error) throw new Error(`Couldn't set up default occasions: ${error.message}`);
}

export type OccasionDraft = {
  id?: string;
  label: string;
  target_formality: number;
  strict: boolean;
  indoor: boolean;
  notes: string | null;
};

/** Creates a new occasion (id from the label) or updates an existing one. */
export async function saveOccasion(userId: string, draft: OccasionDraft): Promise<void> {
  const db = getDb();
  const fields = {
    label: draft.label,
    target_formality: draft.target_formality,
    strict: draft.strict,
    indoor: draft.indoor,
    notes: draft.notes,
  };
  if (draft.id) {
    const { data, error } = await db
      .from("occasions")
      .update(fields)
      .eq("user_id", userId)
      .eq("id", draft.id)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Occasion not found");
    return;
  }
  const existing = await listOccasions(userId);
  const id = randomUUID().replaceAll("-", "");
  const sort_order = Math.max(-1, ...existing.map((o) => o.sort_order)) + 1;
  const { error } = await db.from("occasions").insert({ id, user_id: userId, sort_order, ...fields });
  if (error) throw new Error(error.message);
}

/** Past outfits keep their items; their occasion just becomes blank (FK on delete set null). */
export async function deleteOccasion(userId: string, id: string): Promise<void> {
  const { data, error } = await getDb()
    .from("occasions")
    .delete()
    .eq("user_id", userId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Occasion not found");
}
