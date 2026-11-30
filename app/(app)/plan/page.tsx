import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { CalendarDays } from "lucide-react";
import WeeklyPlanner from "@/components/WeeklyPlanner";
import { defaultWeather } from "@/lib/suggestions";
import { dbConfigured } from "@/lib/db/client";
import { listItems } from "@/lib/db/items";
import { listOccasions } from "@/lib/db/occasions";
import { listPlans } from "@/lib/db/plans";
import { getProfile } from "@/lib/db/profiles";
import { cairoToday } from "@/lib/db/outfits";
import { signPhotoUrls } from "@/lib/db/storage";
import { nextSevenDates } from "@/lib/plan-dates";
import { getCurrentUserId } from "@/lib/session";
import type { Piece } from "@/components/PieceRow";

export default async function PlanPage() {
  await connection();
  if (!dbConfigured()) {
    return <p className="p-5 text-sm text-neutral-500">Supabase isn&apos;t set up yet. Add the keys to .env.local.</p>;
  }

  const userId = await getCurrentUserId();
  if (!userId) redirect("/login");

  const today = cairoToday();
  const dates = nextSevenDates(today);
  const [occasions, items, profile, plans] = await Promise.all([
    listOccasions(userId),
    listItems(userId),
    getProfile(userId),
    listPlans(userId, today, dates[6]),
  ]);
  const itemById = new Map(items.map((item) => [item.id, item]));
  const urls = await signPhotoUrls(
    userId,
    plans.flatMap((plan) => plan.item_ids.map((id) => itemById.get(id)?.photo_path ?? null)),
  );
  const initialPlans = plans.map((plan) => ({
    ...plan,
    pieces: plan.item_ids.flatMap((id): Piece[] => {
      const item = itemById.get(id);
      if (!item) return [];
      return [{
        id: item.id,
        name: item.name,
        subtype: item.subtype,
        color: item.color,
        photoUrl: item.photo_path ? urls[item.photo_path] ?? null : null,
      }];
    }),
  }));
  const dayOptions = dates.map((date) => {
    const value = new Date(`${date}T12:00:00Z`);
    return {
      date,
      weekday: value.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
      day: value.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
      isToday: date === today,
    };
  });
  const defaultOccasionId = occasions.some((occasion) => occasion.id === profile?.default_occasion_id)
    ? profile?.default_occasion_id ?? ""
    : occasions[0]?.id ?? "";

  return (
    <main className="px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-amber-900 dark:text-amber-200">
            <CalendarDays className="size-4" aria-hidden />
            Next 7 days
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Plan outfits</h1>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Save a look for a day ahead.</p>
        </div>
        <Link href="/" className="flex min-h-11 items-center rounded-full border border-neutral-200 px-4 text-sm font-semibold dark:border-neutral-800">
          Today
        </Link>
      </div>

      {occasions.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-neutral-300 p-6 text-center dark:border-neutral-700">
          <p className="font-medium">Add an occasion first</p>
          <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            <Link href="/settings" className="underline">Set up an occasion in Settings</Link> to get outfit ideas.
          </p>
        </div>
      ) : (
        <WeeklyPlanner
          days={dayOptions}
          occasions={occasions.map(({ id, label, target_formality, strict, indoor }) => ({
            id,
            label,
            target_formality,
            strict,
            indoor,
          }))}
          closetItems={items
            .filter((item) => !item.in_wash)
            .map(({ id, name, category, subtype, color, formality, warmth, fit, flags }) => ({
              id,
              name,
              category,
              subtype,
              color,
              formality,
              warmth,
              fit,
              flags,
            }))}
          initialPlans={initialPlans}
          defaultOccasionId={defaultOccasionId}
          defaultWeather={profile?.default_weather ?? defaultWeather()}
        />
      )}
    </main>
  );
}
