import { NextResponse } from "next/server";
import { z } from "zod";
import { authConfigured, createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_S } from "@/lib/auth";
import { createAuthClient, getDb } from "@/lib/db/client";
import { seedOccasionsForUser } from "@/lib/db/occasions";

const Body = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128),
  display_name: z.string().trim().min(1).max(60),
  age_confirmed: z.literal(true),
});

export async function POST(req: Request) {
  if (!authConfigured()) {
    return NextResponse.json({ error: "Account sign-up isn't configured on this server." }, { status: 500 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid email, a password of at least 8 characters, your name, and confirm you are 13 or older." }, { status: 400 });
  }

  const auth = createAuthClient();
  const { data, error } = await auth.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
    user_metadata: { display_name: parsed.data.display_name },
  });
  if (error || !data.user) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return NextResponse.json({ error: "Couldn't create your account. Check the email and try again." }, { status: 400 });
  }

  const userId = data.user.id;
  try {
    const { error: profileError } = await getDb().from("profiles").insert({
      user_id: userId,
      display_name: parsed.data.display_name,
      age_confirmed_at: new Date().toISOString(),
    });
    if (profileError) throw new Error(profileError.message);
    await seedOccasionsForUser(userId);
  } catch (e) {
    const { error: cleanupError } = await auth.auth.admin.deleteUser(userId);
    if (cleanupError) console.error("Could not clean up incomplete account:", cleanupError.message);
    console.error("Account setup failed:", (e as Error).message);
    return NextResponse.json({ error: "Couldn't finish setting up your account. Please try again later." }, { status: 500 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  return res;
}
