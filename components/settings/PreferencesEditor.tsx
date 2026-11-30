"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { savePreferencesAction } from "@/app/(app)/settings/actions";
import { COLOR_INFO } from "@/lib/engine/colors";
import { pretty } from "@/lib/format";
import { COLORS, FITS, WEATHERS, type Color, type Fit, type Item, type Occasion, type Weather } from "@/lib/types";
import type { Profile } from "@/lib/db/profiles";

const chip = "inline-flex min-h-11 items-center justify-center rounded-full border px-3 text-sm font-medium";
const on = "border-amber-800 bg-amber-800 text-white dark:border-amber-300 dark:bg-amber-300 dark:text-neutral-950";
const off = "border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300";
const input = "h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-base dark:border-neutral-700 dark:bg-neutral-900";

export default function PreferencesEditor({
  profile,
  occasions,
  items,
}: {
  profile: Profile;
  occasions: Occasion[];
  items: Item[];
}) {
  const router = useRouter();
  const [favoriteColors, setFavoriteColors] = useState<Color[]>(profile.favorite_colors);
  const [preferredFits, setPreferredFits] = useState<Fit[]>(profile.preferred_fits);
  const [avoidItemIds, setAvoidItemIds] = useState<string[]>(profile.avoid_item_ids.filter((id) => items.some((item) => item.id === id)));
  const [avoidSubtypes, setAvoidSubtypes] = useState<string[]>(profile.avoid_subtypes);
  const [defaultOccasionId, setDefaultOccasionId] = useState(
    occasions.some((occasion) => occasion.id === profile.default_occasion_id) ? profile.default_occasion_id ?? "" : "",
  );
  const [defaultWeather, setDefaultWeather] = useState<Weather | "">(profile.default_weather ?? "");
  const [itemQuery, setItemQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const subtypes = [...new Set([...items.map((item) => item.subtype), ...avoidSubtypes])].sort();
  const filteredItems = items
    .filter((item) => item.name.toLowerCase().includes(itemQuery.trim().toLowerCase()))
    .slice(0, 40);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const result = await savePreferencesAction({
        favorite_colors: favoriteColors,
        preferred_fits: preferredFits,
        avoid_item_ids: avoidItemIds,
        avoid_subtypes: avoidSubtypes,
        default_occasion_id: defaultOccasionId || null,
        default_weather: defaultWeather || null,
      });
      if (result.error) {
        setError(result.error);
      } else {
        setSaved(true);
        router.refresh();
      }
    } catch (e) {
      setError((e as Error).message || "Couldn't save your preferences.");
    }
    setBusy(false);
  }

  function toggle<T extends string>(values: T[], setValues: (next: T[]) => void, value: T) {
    setValues(values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value]);
    setSaved(false);
  }

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Favorite colors</legend>
        <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">These give matching outfits a small boost.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-pressed={favoriteColors.includes(color)}
              onClick={() => toggle(favoriteColors, setFavoriteColors, color)}
              className={`${chip} justify-start gap-2 px-3 ${favoriteColors.includes(color) ? on : off}`}
            >
              <span aria-hidden className="size-4 rounded-full border border-black/10" style={{ backgroundColor: COLOR_INFO[color].hex }} />
              {COLOR_INFO[color].label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Preferred fit</legend>
        <div className="flex flex-wrap gap-2">
          {FITS.map((fit) => (
            <button
              key={fit}
              type="button"
              aria-pressed={preferredFits.includes(fit)}
              onClick={() => toggle(preferredFits, setPreferredFits, fit)}
              className={`${chip} ${preferredFits.includes(fit) ? on : off}`}
            >
              {pretty(fit)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Items to avoid</legend>
        <input
          value={itemQuery}
          onChange={(event) => setItemQuery(event.target.value)}
          placeholder="Search your closet"
          aria-label="Search items to avoid"
          className={`${input} mb-2`}
        />
        {avoidItemIds.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {items.filter((item) => avoidItemIds.includes(item.id)).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => toggle(avoidItemIds, setAvoidItemIds, item.id)}
                className="min-h-11 rounded-full border border-red-300 px-3 text-xs font-medium text-red-700 dark:border-red-900 dark:text-red-300"
              >
                {item.name} ×
              </button>
            ))}
          </div>
        )}
        {filteredItems.length ? (
          <div className="flex max-h-52 flex-col gap-1 overflow-y-auto">
            {filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={avoidItemIds.includes(item.id)}
                onClick={() => toggle(avoidItemIds, setAvoidItemIds, item.id)}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-left text-sm ${avoidItemIds.includes(item.id) ? "bg-amber-800 text-white dark:bg-amber-300 dark:text-neutral-950" : "hover:bg-neutral-100 dark:hover:bg-neutral-900"}`}
              >
                <span className="truncate">{item.name}</span>
                <span className="shrink-0 text-xs opacity-70">{avoidItemIds.includes(item.id) ? "Avoid" : "Add"}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-neutral-500">No matching items.</p>
        )}
        {items.length > 40 && filteredItems.length === 40 && (
          <p className="mt-2 text-xs text-neutral-500">Showing the first 40. Search to find more.</p>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Types to avoid</legend>
        <p className="mb-3 text-sm text-neutral-500 dark:text-neutral-400">Any item with a selected type stays out of outfit picks.</p>
        <div className="flex flex-wrap gap-2">
          {subtypes.map((subtype) => (
            <button
              key={subtype}
              type="button"
              aria-pressed={avoidSubtypes.includes(subtype)}
              onClick={() => toggle(avoidSubtypes, setAvoidSubtypes, subtype)}
              className={`${chip} ${avoidSubtypes.includes(subtype) ? on : off}`}
            >
              {pretty(subtype)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Usual occasion
          <select value={defaultOccasionId} onChange={(event) => setDefaultOccasionId(event.target.value)} className={`${input} mt-2 font-normal`}>
            <option value="">No default</option>
            {occasions.map((occasion) => <option key={occasion.id} value={occasion.id}>{occasion.label}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Usual weather
          <select value={defaultWeather} onChange={(event) => setDefaultWeather(event.target.value as Weather | "")} className={`${input} mt-2 font-normal`}>
            <option value="">Use Cairo season</option>
            {WEATHERS.map((weather) => <option key={weather} value={weather}>{pretty(weather)}</option>)}
          </select>
        </label>
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
      {saved && <p role="status" className="text-sm text-green-700 dark:text-green-400">Saved.</p>}
      <button
        type="button"
        onClick={save}
        disabled={busy}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-800 text-sm font-semibold text-white disabled:opacity-50 dark:bg-amber-300 dark:text-neutral-950"
      >
        {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        {busy ? "Saving…" : "Save preferences"}
      </button>
    </div>
  );
}
