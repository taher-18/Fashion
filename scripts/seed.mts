// Loads docs/seed/wardrobe.json into one existing Closet account.
// Run with SEED_USER_ID=<auth user id> npm run seed after the account schema is installed.
// Safe to re-run: items are only added if that account has no item with the same name.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { CATEGORIES, COLORS, FITS, FLAGS } from "../lib/types.ts";

const SeedItem = z.object({
  name: z.string().min(1),
  brand: z.string().nullable(),
  category: z.enum(CATEGORIES),
  subtype: z.string().min(1),
  color: z.enum(COLORS),
  formality: z.number().int().min(1).max(5),
  warmth: z.number().int().min(1).max(5),
  fit: z.enum(FITS).nullable(),
  flags: z.array(z.enum(FLAGS)),
  notes: z.string().nullable(),
  needs_confirm: z.boolean(),
});
const SeedFile = z.object({ items: z.array(SeedItem) });

function fail(msg: string): never {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const userId = process.env.SEED_USER_ID;
if (!url || !key) fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
if (!userId || !z.uuid().safeParse(userId).success) fail("Set SEED_USER_ID to the UUID of an existing Closet account.");

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const profile = await db.from("profiles").select("user_id").eq("user_id", userId).maybeSingle();
if (profile.error) fail(`Profiles: ${profile.error.message}`);
if (!profile.data) fail("SEED_USER_ID must belong to an existing Closet account.");

const raw: unknown = JSON.parse(readFileSync(new URL("../docs/seed/wardrobe.json", import.meta.url), "utf8"));
const parsed = SeedFile.safeParse(raw);
if (!parsed.success) fail(`docs/seed/wardrobe.json is invalid:\n${z.prettifyError(parsed.error)}`);
const seedItems = parsed.data.items;

// 1. Items (skip names this account already has so re-running never duplicates)
const existing = await db.from("items").select("name").eq("user_id", userId);
if (existing.error) fail(`Items: ${existing.error.message}`);
const have = new Set(existing.data.map((r: { name: string }) => r.name.toLowerCase()));
const toInsert = seedItems.filter((i) => !have.has(i.name.toLowerCase()));

if (toInsert.length > 0) {
  const ins = await db.from("items").insert(toInsert.map((item) => ({ ...item, user_id: userId })));
  if (ins.error) fail(`Items: ${ins.error.message}`);
}
console.log(`✓ Items: ${toInsert.length} added, ${seedItems.length - toInsert.length} already there`);

// 2. Summary for this account
const { count, error } = await db.from("items").select("*", { count: "exact", head: true }).eq("user_id", userId);
if (error) fail(error.message);
const { data: perCat, error: catErr } = await db.from("items").select("category").eq("user_id", userId);
if (catErr) fail(catErr.message);
const tally: Record<string, number> = {};
for (const r of perCat) tally[r.category] = (tally[r.category] ?? 0) + 1;
console.log(`✓ Closet now has ${count} items:`, tally);
