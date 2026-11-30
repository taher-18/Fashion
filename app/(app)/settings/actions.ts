"use server";

import { cookies } from "next/headers";
import { AI_COOKIE } from "@/lib/ai/client";
import { deleteOccasion, saveOccasion } from "@/lib/db/occasions";
import { saveProfilePreferences, updateDisplayName } from "@/lib/db/profiles";
import { getCurrentUserId } from "@/lib/session";
import { DisplayNameInput, OCCASION_ID_RE, OccasionInput, ProfilePreferencesInput, firstIssue } from "@/lib/validation";

type Result = { error: string | null };
type Access = { userId: string } | { error: string };

async function guard(): Promise<Access> {
  const userId = await getCurrentUserId();
  return userId ? { userId } : { error: "Not logged in" };
}

export async function setAiEnabled(on: boolean): Promise<Result> {
  const access = await guard();
  if ("error" in access) return access;
  (await cookies()).set(AI_COOKIE, on ? "on" : "off", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return { error: null };
}

export async function saveOccasionAction(input: unknown): Promise<Result> {
  const access = await guard();
  if ("error" in access) return access;
  const parsed = OccasionInput.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  try {
    await saveOccasion(access.userId, parsed.data);
    return { error: null };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function savePreferencesAction(input: unknown): Promise<Result> {
  const access = await guard();
  if ("error" in access) return access;
  const parsed = ProfilePreferencesInput.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  try {
    await saveProfilePreferences(access.userId, parsed.data);
    return { error: null };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function updateDisplayNameAction(input: unknown): Promise<Result> {
  const access = await guard();
  if ("error" in access) return access;
  const parsed = DisplayNameInput.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  try {
    await updateDisplayName(access.userId, parsed.data);
    return { error: null };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function deleteOccasionAction(id: string): Promise<Result> {
  const access = await guard();
  if ("error" in access) return access;
  if (!OCCASION_ID_RE.test(id)) return { error: "Unknown occasion" };
  try {
    await deleteOccasion(access.userId, id);
    return { error: null };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
