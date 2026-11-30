import { randomUUID } from "node:crypto";
import { getDb } from "./client";

const BUCKET = "clothes";
const SIGNED_URL_TTL_S = 60 * 60; // 1 hour

export async function uploadItemPhoto(userId: string, bytes: ArrayBuffer): Promise<string> {
  return uploadJpeg(`${userId}/items/${randomUUID()}.jpg`, bytes);
}

/** Mirror selfies for Rate my fit live under selfies/ in the same private bucket. */
export async function uploadSelfie(userId: string, bytes: ArrayBuffer): Promise<string> {
  return uploadJpeg(`${userId}/selfies/${randomUUID()}.jpg`, bytes);
}

async function uploadJpeg(path: string, bytes: ArrayBuffer): Promise<string> {
  const { error } = await getDb()
    .storage.from(BUCKET)
    .upload(path, bytes, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(`Photo upload failed: ${error.message}`);
  return path;
}

export async function removePhotos(userId: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const allowed = paths.filter((path) => path.startsWith(`${userId}/`) || /^(items|selfies)\/[0-9a-f-]{36}\.jpg$/.test(path));
  if (allowed.length !== paths.length) throw new Error("One or more photos don't belong to this account");
  const { error } = await getDb().storage.from(BUCKET).remove(allowed);
  if (error) console.error("Photo cleanup failed:", error.message);
}

export async function removePhotosStrict(userId: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const allowed = paths.filter((path) => path.startsWith(`${userId}/`) || /^(items|selfies)\/[0-9a-f-]{36}\.jpg$/.test(path));
  if (allowed.length !== paths.length) throw new Error("One or more photos don't belong to this account");
  const { error } = await getDb().storage.from(BUCKET).remove(allowed);
  if (error) throw new Error(`Couldn't delete photo: ${error.message}`);
}

export async function assertPhotoPathsOwned(userId: string, paths: string[]): Promise<void> {
  const unique = [...new Set(paths)];
  const prefixed = unique.filter((path) => path.startsWith(`${userId}/`));
  const legacy = unique.filter((path) => /^(items|selfies)\/[0-9a-f-]{36}\.jpg$/.test(path));
  if (prefixed.length + legacy.length !== unique.length) {
    throw new Error("One or more photos don't belong to this account");
  }
  if (!legacy.length) return;

  const db = getDb();
  const [items, checks] = await Promise.all([
    db.from("items").select("photo_path").eq("user_id", userId).in("photo_path", legacy),
    db.from("fit_checks").select("photo_path").eq("user_id", userId).in("photo_path", legacy),
  ]);
  const error = items.error ?? checks.error;
  if (error) throw new Error(`Couldn't verify photo ownership: ${error.message}`);
  const owned = new Set([
    ...(items.data ?? []).map((row: { photo_path: string | null }) => row.photo_path),
    ...(checks.data ?? []).map((row: { photo_path: string | null }) => row.photo_path),
  ]);
  if (legacy.some((path) => !owned.has(path))) throw new Error("One or more photos don't belong to this account");
}

/** Map of photo_path -> short-lived signed URL (the bucket is private). */
export async function signPhotoUrls(userId: string, paths: (string | null)[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (unique.length === 0) return {};
  await assertPhotoPathsOwned(userId, unique);
  const prefixed = unique.filter((path) => path.startsWith(`${userId}/`));
  const legacy = unique.filter((path) => /^(items|selfies)\/[0-9a-f-]{36}\.jpg$/.test(path));

  const { data, error } = await getDb().storage.from(BUCKET).createSignedUrls([...prefixed, ...legacy], SIGNED_URL_TTL_S);
  if (error) throw new Error(`Couldn't load photos: ${error.message}`);
  const out: Record<string, string> = {};
  for (const row of data) {
    if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  }
  return out;
}
