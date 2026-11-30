import type { RateResult } from "@/lib/ai/schemas";
import { getDb } from "./client";
import { assertPhotoPathsOwned, removePhotosStrict } from "./storage";

export type FitCheck = {
  id: string;
  photo_path: string;
  occasion_id: string | null;
  ai_result: RateResult;
  created_at: string;
};

export async function listFitChecks(userId: string): Promise<FitCheck[]> {
  const { data, error } = await getDb()
    .from("fit_checks")
    .select("id, photo_path, occasion_id, ai_result, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as FitCheck[];
}

export async function saveFitCheck(
  userId: string,
  input: { photo_path: string; occasion_id: string; ai_result: RateResult },
): Promise<string> {
  const { data, error } = await getDb().from("fit_checks").insert({ ...input, user_id: userId }).select("id").single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

export async function deleteFitCheck(userId: string, id: string): Promise<boolean> {
  const db = getDb();
  const { data: check, error: readError } = await db
    .from("fit_checks")
    .select("photo_path")
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!check) return false;

  await assertPhotoPathsOwned(userId, [check.photo_path]);
  await removePhotosStrict(userId, [check.photo_path]);
  const { data, error } = await db
    .from("fit_checks")
    .delete()
    .eq("user_id", userId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}
