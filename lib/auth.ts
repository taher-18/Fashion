import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const SESSION_COOKIE = "closet_session";
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;
const UserId = z.uuid();

function secret(): string | null {
  const value = process.env.SESSION_SECRET;
  return value && value.length >= 16 ? value : null;
}

function sign(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function authConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY && secret());
}

export function createSessionToken(userId: string, now = Date.now()): string {
  const key = secret();
  if (!key) throw new Error("SESSION_SECRET is missing or shorter than 16 characters");
  if (!UserId.safeParse(userId).success) throw new Error("A valid user id is required to create a session");
  const exp = String(now + SESSION_MAX_AGE_S * 1000);
  const payload = `${userId}.${exp}`;
  return `${payload}.${sign(payload, key)}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now()): string | null {
  const key = secret();
  if (!token || !key) return null;
  const [userId, exp, signature, ...rest] = token.split(".");
  if (rest.length || !UserId.safeParse(userId).success || !exp || !signature || !/^\d+$/.test(exp)) return null;
  if (Number(exp) < now) return null;
  const payload = `${userId}.${exp}`;
  return safeEqual(signature, sign(payload, key)) ? userId : null;
}
