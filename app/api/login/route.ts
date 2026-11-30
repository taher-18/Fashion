import { NextResponse } from "next/server";
import { z } from "zod";
import { isDeletionExpired } from "@/lib/account";
import { authConfigured, createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_S } from "@/lib/auth";
import { createAuthClient, getDb } from "@/lib/db/client";

const Body = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
});

export async function POST(req: Request) {
  if (!authConfigured()) {
    return NextResponse.json(
      { error: "Account sign-in isn't configured on this server." },
      { status: 500 },
    );
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  }

  const { data, error } = await createAuthClient().auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await getDb()
    .from("profiles")
    .select("user_id, deletion_requested_at")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) {
    return NextResponse.json({ error: "Couldn't load your account. Please try again later." }, { status: 500 });
  }
  if (!profile) {
    return NextResponse.json({ error: "Account setup is incomplete. Contact support." }, { status: 403 });
  }
  if (isDeletionExpired(profile.deletion_requested_at)) {
    return NextResponse.json({ error: "The account deletion period has ended. The account is being removed." }, { status: 403 });
  }
  const { error: cancelDeletionError } = await getDb()
    .from("profiles")
    .update({ deletion_requested_at: null })
    .eq("user_id", data.user.id);
  if (cancelDeletionError) {
    return NextResponse.json({ error: "Couldn't restore your account. Please try again later." }, { status: 500 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(data.user.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  return res;
}
