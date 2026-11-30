import { NextResponse } from "next/server";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/account";
import { getDb } from "@/lib/db/client";
import { jsonError, requireLogin } from "@/lib/session";

export async function POST() {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;

  const db = getDb();
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("deletion_requested_at")
    .eq("user_id", auth.userId)
    .maybeSingle();
  if (profileError) return jsonError("Couldn't load your account. Please try again.", 500);
  if (!profile) return jsonError("Account not found", 404);

  const requestedAt = profile.deletion_requested_at ?? new Date().toISOString();
  if (!profile.deletion_requested_at) {
    const { error } = await db
      .from("profiles")
      .update({ deletion_requested_at: requestedAt })
      .eq("user_id", auth.userId);
    if (error) return jsonError("Couldn't schedule account deletion. Please try again.", 500);
  }
  const deleteAfter = new Date(Date.parse(requestedAt) + ACCOUNT_DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return NextResponse.json({ delete_after: deleteAfter });
}
