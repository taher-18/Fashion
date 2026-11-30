import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/account";
import { createAuthClient, getDb } from "./client";

const BUCKET = "clothes";
const BATCH_SIZE = 100;
const ACCOUNT_BATCH_SIZE = 500;

export async function deleteExpiredAccounts(now = Date.now()): Promise<{ deleted: number; failed: number }> {
  const cutoff = new Date(now - ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const db = getDb();
  const { data: profiles, error } = await db
    .from("profiles")
    .select("user_id")
    .lte("deletion_requested_at", cutoff)
    .order("deletion_requested_at")
    .limit(ACCOUNT_BATCH_SIZE);
  if (error) throw new Error(`Couldn't find expired accounts: ${error.message}`);

  const auth = createAuthClient();
  let deleted = 0;
  let failed = 0;
  for (const profile of profiles) {
    try {
      await deleteUserPhotos(profile.user_id);
      const { error: deleteError } = await auth.auth.admin.deleteUser(profile.user_id);
      if (deleteError) throw new Error(deleteError.message);
      deleted++;
    } catch (e) {
      failed++;
      console.error("Scheduled account deletion failed:", (e as Error).message);
    }
  }
  return { deleted, failed };
}

async function deleteUserPhotos(userId: string): Promise<void> {
  const db = getDb();
  const [items, checks] = await Promise.all([
    db.from("items").select("photo_path").eq("user_id", userId),
    db.from("fit_checks").select("photo_path").eq("user_id", userId),
  ]);
  const queryError = items.error ?? checks.error;
  if (queryError) throw new Error(`Couldn't list account photos: ${queryError.message}`);

  const paths = new Set([
    ...(items.data ?? []).flatMap((row) => row.photo_path ? [row.photo_path] : []),
    ...(checks.data ?? []).map((row) => row.photo_path),
    ...(await listStoragePaths(userId)),
  ]);
  const storage = db.storage.from(BUCKET);
  const allPaths = [...paths];
  for (let index = 0; index < allPaths.length; index += BATCH_SIZE) {
    const { error } = await storage.remove(allPaths.slice(index, index + BATCH_SIZE));
    if (error) throw new Error(`Couldn't remove account photos: ${error.message}`);
  }
}

async function listStoragePaths(prefix: string): Promise<string[]> {
  const storage = getDb().storage.from(BUCKET);
  const paths: string[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await storage.list(prefix, { limit: BATCH_SIZE, offset });
    if (error) throw new Error(`Couldn't list account photo folder: ${error.message}`);
    for (const entry of data) {
      const path = `${prefix}/${entry.name}`;
      if (entry.id === null) paths.push(...await listStoragePaths(path));
      else paths.push(path);
    }
    if (data.length < BATCH_SIZE) break;
    offset += BATCH_SIZE;
  }
  return paths;
}
