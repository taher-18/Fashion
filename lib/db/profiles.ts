import { createAuthClient, getDb } from "./client";
import type { z } from "zod";
import type { Color, Fit, Weather } from "@/lib/types";
import type { ProfilePreferencesInput } from "@/lib/validation";

export type Profile = {
  user_id: string;
  display_name: string;
  age_confirmed_at: string;
  deletion_requested_at: string | null;
  created_at: string;
  favorite_colors: Color[];
  preferred_fits: Fit[];
  avoid_item_ids: string[];
  avoid_subtypes: string[];
  default_occasion_id: string | null;
  default_weather: Weather | null;
};

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await getDb().from("profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    ...(data as Omit<Profile, "favorite_colors" | "preferred_fits" | "avoid_item_ids" | "avoid_subtypes" | "default_occasion_id" | "default_weather">),
    favorite_colors: data.favorite_colors ?? [],
    preferred_fits: data.preferred_fits ?? [],
    avoid_item_ids: data.avoid_item_ids ?? [],
    avoid_subtypes: data.avoid_subtypes ?? [],
    default_occasion_id: data.default_occasion_id ?? null,
    default_weather: data.default_weather ?? null,
  };
}

export async function getAccountEmail(userId: string): Promise<string> {
  const { data, error } = await createAuthClient().auth.admin.getUserById(userId);
  if (error) throw new Error(`Couldn't load account email: ${error.message}`);
  if (!data.user?.email) throw new Error("This account doesn't have an email address");
  return data.user.email;
}

export async function updateDisplayName(userId: string, displayName: string): Promise<void> {
  const { data, error } = await getDb()
    .from("profiles")
    .update({ display_name: displayName })
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Profile not found");
}

export async function saveProfilePreferences(userId: string, input: z.output<typeof ProfilePreferencesInput>): Promise<void> {
  const db = getDb();
  if (input.default_occasion_id) {
    const { data, error } = await db
      .from("occasions")
      .select("id")
      .eq("user_id", userId)
      .eq("id", input.default_occasion_id)
      .maybeSingle();
    if (error) throw new Error(`Couldn't check the default occasion: ${error.message}`);
    if (!data) throw new Error("That default occasion isn't in your account");
  }
  if (input.avoid_item_ids.length) {
    const { data, error } = await db
      .from("items")
      .select("id")
      .eq("user_id", userId)
      .in("id", input.avoid_item_ids);
    if (error) throw new Error(`Couldn't check avoided items: ${error.message}`);
    if (data.length !== input.avoid_item_ids.length) throw new Error("One or more avoided items aren't in your closet");
  }
  const { data, error } = await db
    .from("profiles")
    .update(input)
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Profile not found");
}
