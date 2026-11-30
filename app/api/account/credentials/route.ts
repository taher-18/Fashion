import { NextResponse } from "next/server";
import { z } from "zod";
import { authConfigured } from "@/lib/auth";
import { createAuthClient } from "@/lib/db/client";
import { jsonError, requireLogin } from "@/lib/session";
import { getAccountEmail } from "@/lib/db/profiles";

const Body = z.object({
  current_password: z.string().min(1).max(128),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()).optional(),
  password: z.string().min(8).max(128).optional(),
}).strict().refine((value) => value.email !== undefined || value.password !== undefined, {
  message: "Enter a new email or password",
});

export async function PATCH(req: Request) {
  if (!authConfigured()) return jsonError("Account updates aren't configured on this server.", 500);
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Check your details and try again.", 400);

  try {
    const currentEmail = await getAccountEmail(auth.userId);
    const client = createAuthClient();
    const { data: signedIn, error: signInError } = await client.auth.signInWithPassword({
      email: currentEmail,
      password: parsed.data.current_password,
    });
    if (signInError || signedIn.user?.id !== auth.userId) return jsonError("Current password is incorrect.", 401);

    const attributes: { email?: string; email_confirm?: boolean; password?: string } = {};
    if (parsed.data.email && parsed.data.email !== currentEmail) {
      attributes.email = parsed.data.email;
      attributes.email_confirm = true;
    }
    if (parsed.data.password) attributes.password = parsed.data.password;
    if (Object.keys(attributes).length === 0) return jsonError("There are no account changes to save.", 400);

    const { error } = await client.auth.admin.updateUserById(auth.userId, attributes);
    if (error) return jsonError("Couldn't update sign-in details. Check that the email is available and try again.", 400);
    return NextResponse.json({ ok: true, email: attributes.email ?? currentEmail });
  } catch (e) {
    return jsonError((e as Error).message || "Couldn't update sign-in details.", 500);
  }
}
