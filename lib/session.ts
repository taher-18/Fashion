import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isDeletionExpired } from "./account";
import { SESSION_COOKIE, verifySessionToken } from "./auth";
import { getDb } from "./db/client";

export async function getCurrentUserId(): Promise<string | null> {
  const userId = verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!userId) return null;

  const { data, error } = await getDb()
    .from("profiles")
    .select("user_id, deletion_requested_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't verify your account: ${error.message}`);
  if (isDeletionExpired(data?.deletion_requested_at ?? null)) return null;
  return data?.user_id ?? null;
}

export async function isLoggedIn(): Promise<boolean> {
  return Boolean(await getCurrentUserId());
}

export function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export type LoginRequired = { userId: string } | { response: NextResponse };

export async function requireLogin(): Promise<LoginRequired> {
  const userId = await getCurrentUserId();
  return userId ? { userId } : { response: jsonError("Not logged in", 401) };
}
