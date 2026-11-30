"use client";

import { useState } from "react";
import { CalendarDays, CalendarPlus, LoaderCircle, Trash2, TriangleAlert } from "lucide-react";
import PieceRow, { type Piece } from "@/components/PieceRow";
import { planApi } from "@/lib/client/api";
import { scoreOutfit } from "@/lib/engine/rules";
import type { EngineOccasion, Outfit } from "@/lib/engine/types";
import type { Category, Color, Fit, OutfitPlan, Weather } from "@/lib/types";
import type { SuggestionView } from "@/lib/suggestions";

type DayOption = { date: string; weekday: string; day: string; isToday: boolean };
type OccasionOption = EngineOccasion;
type PlanView = OutfitPlan & { pieces: Piece[] };
type ClosetPiece = {
  id: string;
  name: string;
  category: Category;
  subtype: string;
  color: Color;
  formality: number;
  warmth: number;
  fit: Fit | null;
  flags: string[];
};
type ManualDraft = {
  base: string;
  mid: string;
  jacket: string;
  pants: string;
  shoes: string;
  accessories: string[];
};
type ManualSlot = Exclude<keyof ManualDraft, "accessories">;

const EMPTY_DRAFT: ManualDraft = { base: "", mid: "", jacket: "", pants: "", shoes: "", accessories: [] };
const MANUAL_SLOTS: { key: ManualSlot; label: string; category: Category; required: boolean }[] = [
  { key: "base", label: "Top", category: "base", required: true },
  { key: "pants", label: "Pants", category: "pants", required: true },
  { key: "shoes", label: "Shoes", category: "shoes", required: true },
  { key: "mid", label: "Mid-layer", category: "mid", required: false },
  { key: "jacket", label: "Jacket", category: "jacket", required: false },
];

const WEATHER_OPTIONS: { value: Weather; label: string }[] = [
  { value: "hot", label: "Hot" },
  { value: "warm", label: "Warm" },
  { value: "mild", label: "Mild" },
  { value: "cold", label: "Cold" },
];

function weatherWarning(outfit: Outfit, weather: Weather): string | null {
  if ((weather === "hot" || weather === "warm") && (outfit.mid || outfit.jacket)) {
    return "Hot and warm weather usually works best without extra layers.";
  }
  if (weather === "mild" && !(
    (outfit.mid && !outfit.jacket) ||
    (!outfit.mid && outfit.jacket && outfit.jacket.warmth <= 3)
  )) {
    return "Mild weather usually suits one light layer.";
  }
  if (weather === "cold" && (!outfit.mid || !outfit.jacket)) {
    return "Cold weather usually needs a mid-layer and a jacket.";
  }
  return null;
}

export default function WeeklyPlanner({
  days,
  occasions,
  closetItems,
  initialPlans,
  defaultOccasionId,
  defaultWeather,
}: {
  days: DayOption[];
  occasions: OccasionOption[];
  closetItems: ClosetPiece[];
  initialPlans: PlanView[];
  defaultOccasionId: string;
  defaultWeather: Weather;
}) {
  const firstDayPlan = initialPlans.find((plan) => plan.planned_on === days[0]?.date);
  const [plans, setPlans] = useState(initialPlans);
  const [selectedDate, setSelectedDate] = useState(days[0]?.date ?? "");
  const [occasionId, setOccasionId] = useState(firstDayPlan?.occasion_id ?? defaultOccasionId);
  const [weather, setWeather] = useState(firstDayPlan?.weather ?? defaultWeather);
  const [mode, setMode] = useState<"suggestions" | "manual">("suggestions");
  const [manualDraft, setManualDraft] = useState<ManualDraft>(EMPTY_DRAFT);
  const [suggestions, setSuggestions] = useState<SuggestionView[]>([]);
  const [emptyReason, setEmptyReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedPlan = plans.find((plan) => plan.planned_on === selectedDate) ?? null;
  const selectedOccasion = occasions.find((occasion) => occasion.id === occasionId);
  const locked = busy || savingId !== null || removing;
  const itemById = new Map(closetItems.map((item) => [item.id, item]));
  const manualBase = itemById.get(manualDraft.base);
  const manualPants = itemById.get(manualDraft.pants);
  const manualShoes = itemById.get(manualDraft.shoes);
  const manualOutfit: Outfit | null = manualBase && manualPants && manualShoes
    ? {
        base: manualBase,
        mid: manualDraft.mid ? itemById.get(manualDraft.mid) ?? null : null,
        jacket: manualDraft.jacket ? itemById.get(manualDraft.jacket) ?? null : null,
        pants: manualPants,
        shoes: manualShoes,
        accessories: manualDraft.accessories.flatMap((id) => {
          const item = itemById.get(id);
          return item ? [item] : [];
        }),
      }
    : null;
  const manualWeatherWarning = manualOutfit ? weatherWarning(manualOutfit, weather) : null;
  const manualWarnings = manualOutfit && selectedOccasion
    ? [
        ...(manualWeatherWarning ? [manualWeatherWarning] : []),
        ...scoreOutfit(manualOutfit, selectedOccasion, weather).reasons
          .filter((reason) => reason.points < 0)
          .map((reason) => reason.text),
      ].filter((warning, index, warnings) => warnings.indexOf(warning) === index).slice(0, 3)
    : [];
  const manualPieces: Piece[] = manualOutfit
    ? [
        manualOutfit.base,
        manualOutfit.mid,
        manualOutfit.jacket,
        manualOutfit.pants,
        manualOutfit.shoes,
        ...manualOutfit.accessories,
      ].flatMap((item) => item ? [{ id: item.id, name: item.name, subtype: item.subtype, color: item.color, photoUrl: null }] : [])
    : [];

  function selectDay(date: string) {
    const plan = plans.find((entry) => entry.planned_on === date);
    setSelectedDate(date);
    setOccasionId(plan?.occasion_id ?? defaultOccasionId);
    setWeather(plan?.weather ?? defaultWeather);
    setSuggestions([]);
    setEmptyReason(null);
    setError(null);
    setNotice(null);
  }

  async function getIdeas() {
    if (!occasionId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setSuggestions([]);
    setEmptyReason(null);
    try {
      const result = await planApi.suggestions({ occasion_id: occasionId, weather });
      setSuggestions(result.outfits);
      setEmptyReason(result.emptyReason);
    } catch (e) {
      setError((e as Error).message || "Couldn't load outfit ideas.");
    } finally {
      setBusy(false);
    }
  }

  async function save(outfit: SuggestionView) {
    setSavingId(outfit.itemIds.join("|"));
    setError(null);
    setNotice(null);
    try {
      const { plan } = await planApi.save({
        planned_on: selectedDate,
        item_ids: outfit.itemIds,
        occasion_id: occasionId,
        weather,
      });
      setPlans((current) => [...current.filter((entry) => entry.planned_on !== selectedDate), { ...plan, pieces: outfit.pieces }]);
      setSuggestions([]);
      setNotice("Outfit planned. It won't be marked as worn.");
    } catch (e) {
      setError((e as Error).message || "Couldn't save this plan.");
    } finally {
      setSavingId(null);
    }
  }

  async function saveManualOutfit() {
    if (!manualOutfit) return;
    const itemIds = manualPieces.map((piece) => piece.id);
    setSavingId(itemIds.join("|"));
    setError(null);
    setNotice(null);
    try {
      const { plan } = await planApi.save({
        planned_on: selectedDate,
        item_ids: itemIds,
        occasion_id: occasionId,
        weather,
      });
      setPlans((current) => [...current.filter((entry) => entry.planned_on !== selectedDate), { ...plan, pieces: manualPieces }]);
      setNotice("Outfit planned. It won't be marked as worn.");
    } catch (e) {
      setError((e as Error).message || "Couldn't save this plan.");
    } finally {
      setSavingId(null);
    }
  }

  async function remove() {
    setRemoving(true);
    setError(null);
    setNotice(null);
    try {
      await planApi.remove(selectedDate);
      setPlans((current) => current.filter((entry) => entry.planned_on !== selectedDate));
      setNotice("Plan removed.");
    } catch (e) {
      setError((e as Error).message || "Couldn't remove this plan.");
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="mt-5 flex flex-col gap-5">
      <section>
        <h2 className="mb-2 text-sm font-semibold">Choose a day</h2>
        <div className="flex gap-2 overflow-x-auto pb-2" role="group" aria-label="Days to plan">
          {days.map((day) => {
            const planned = plans.some((plan) => plan.planned_on === day.date);
            const active = selectedDate === day.date;
            return (
              <button
                key={day.date}
                type="button"
                aria-pressed={active}
                onClick={() => selectDay(day.date)}
                disabled={locked}
                className={`flex min-h-16 min-w-[4.5rem] flex-col items-center justify-center rounded-xl border px-3 text-sm ${
                  active
                    ? "border-amber-800 bg-amber-800 text-white dark:border-amber-300 dark:bg-amber-300 dark:text-neutral-950"
                    : "border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
                }`}
              >
                <span className="text-xs">{day.isToday ? "Today" : day.weekday}</span>
                <span className="font-semibold">{day.day}</span>
                {planned && <span className="text-[10px] font-medium">Planned</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
        <h2 className="text-lg font-semibold">Plan this day</h2>
        <label className="mt-4 block text-sm font-semibold" htmlFor="plan-occasion">Where are you going?</label>
        <select
          id="plan-occasion"
          value={occasionId}
          disabled={locked}
          onChange={(event) => {
            setOccasionId(event.target.value);
            setSuggestions([]);
            setEmptyReason(null);
          }}
          className="mt-2 h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-base dark:border-neutral-700 dark:bg-neutral-900"
        >
          {occasions.length === 0 && <option value="">No occasions set up</option>}
          {occasions.map((occasion) => <option key={occasion.id} value={occasion.id}>{occasion.label}</option>)}
        </select>

        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-semibold">Weather</legend>
          <div className="grid grid-cols-4 gap-2">
            {WEATHER_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={weather === option.value}
                disabled={locked}
                onClick={() => {
                  setWeather(option.value);
                  setSuggestions([]);
                  setEmptyReason(null);
                }}
                className={`min-h-11 rounded-full border px-2 text-sm font-medium ${
                  weather === option.value
                    ? "border-amber-800 bg-amber-800 text-white dark:border-amber-300 dark:bg-amber-300 dark:text-neutral-950"
                    : "border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-neutral-100 p-1 dark:bg-neutral-800" role="group" aria-label="Choose how to plan">
          <button
            type="button"
            aria-pressed={mode === "suggestions"}
            onClick={() => setMode("suggestions")}
            disabled={locked}
            className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${mode === "suggestions" ? "bg-white text-neutral-950 shadow-sm dark:bg-neutral-950 dark:text-white" : "text-neutral-600 dark:text-neutral-300"}`}
          >
            Outfit ideas
          </button>
          <button
            type="button"
            aria-pressed={mode === "manual"}
            onClick={() => setMode("manual")}
            disabled={locked}
            className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${mode === "manual" ? "bg-white text-neutral-950 shadow-sm dark:bg-neutral-950 dark:text-white" : "text-neutral-600 dark:text-neutral-300"}`}
          >
            Choose pieces
          </button>
        </div>

        {mode === "suggestions" ? (
          <button
            type="button"
            onClick={getIdeas}
            disabled={!occasionId || locked}
            className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-800 px-4 text-sm font-semibold text-white hover:bg-amber-900 disabled:opacity-50 dark:bg-amber-300 dark:text-neutral-950 dark:hover:bg-amber-200"
          >
            {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {busy ? "Finding outfits…" : "Get outfit ideas"}
          </button>
        ) : (
          <div className="mt-4">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Pick a top, pants, and shoes. Add layers or accessories if you like.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MANUAL_SLOTS.map((slot) => {
                const options = closetItems.filter((item) => item.category === slot.category);
                return (
                  <label key={slot.key} className="block text-sm font-medium">
                    {slot.label}{slot.required ? <span className="text-amber-800 dark:text-amber-300"> · required</span> : <span className="text-neutral-500"> · optional</span>}
                    <select
                      value={manualDraft[slot.key]}
                      onChange={(event) => setManualDraft((current) => ({ ...current, [slot.key]: event.target.value }))}
                      disabled={locked}
                      className="mt-1.5 h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base dark:border-neutral-700 dark:bg-neutral-900"
                    >
                      <option value="">{slot.required ? `Choose ${slot.label.toLowerCase()}` : `No ${slot.label.toLowerCase()}`}</option>
                      {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                );
              })}
            </div>

            {closetItems.some((item) => item.category === "accessory") && (
              <fieldset className="mt-4">
                <legend className="text-sm font-medium">Accessories · optional</legend>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {closetItems.filter((item) => item.category === "accessory").map((item) => {
                    const checked = manualDraft.accessories.includes(item.id);
                    return (
                      <label key={item.id} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 text-sm ${checked ? "border-amber-700 bg-amber-50 dark:border-amber-300 dark:bg-amber-950/40" : "border-neutral-200 dark:border-neutral-800"}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setManualDraft((current) => ({
                            ...current,
                            accessories: checked
                              ? current.accessories.filter((id) => id !== item.id)
                              : [...current.accessories, item.id],
                          }))}
                          disabled={locked}
                          className="size-4 accent-amber-800"
                        />
                        <span className="font-medium">{item.name}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {manualOutfit && (
              <>
                <div className="mt-4 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                  <p className="mb-2 text-sm font-semibold">Your outfit</p>
                  <PieceRow pieces={manualPieces} />
                </div>
                {manualWarnings.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100" aria-label="Outfit suggestions">
                    {manualWarnings.map((warning) => (
                      <li key={warning} className="flex items-start gap-2">
                        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {warning}
                      </li>
                    ))}
                    <li className="text-xs text-amber-800 dark:text-amber-200">You can still save this outfit.</li>
                  </ul>
                )}
              </>
            )}

            <button
              type="button"
              onClick={saveManualOutfit}
              disabled={!manualOutfit || !occasionId || locked}
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-800 px-4 text-sm font-semibold text-white hover:bg-amber-900 disabled:opacity-50 dark:bg-amber-300 dark:text-neutral-950 dark:hover:bg-amber-200"
            >
              {savingId && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
              <CalendarPlus className="size-4" aria-hidden />
              Save my outfit for this day
            </button>
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
        {notice && <p role="status" className="mt-3 text-sm font-medium text-amber-900 dark:text-amber-200">{notice}</p>}

        {selectedPlan && (
          <div className="mt-5 rounded-xl bg-amber-50 p-3 dark:bg-amber-950/40">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Planned outfit</p>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  {occasions.find((entry) => entry.id === selectedPlan.occasion_id)?.label ?? "Occasion"} · {selectedPlan.weather}
                </p>
              </div>
              <button
                type="button"
                onClick={remove}
                disabled={locked}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-neutral-700 hover:bg-amber-100 disabled:opacity-50 dark:text-neutral-200 dark:hover:bg-amber-900/60"
                aria-label="Remove planned outfit"
              >
                {removing ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}
              </button>
            </div>
            {selectedPlan.pieces.length > 0 ? (
              <>
                <div className="mt-3"><PieceRow pieces={selectedPlan.pieces} /></div>
                {selectedPlan.pieces.length < selectedPlan.item_ids.length && (
                  <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">Some items in this plan are no longer in your closet.</p>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">Some items in this plan are no longer in your closet.</p>
            )}
          </div>
        )}

        {mode === "suggestions" && emptyReason && suggestions.length === 0 && (
          <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">{emptyReason}</p>
        )}
      </section>

      {mode === "suggestions" && suggestions.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold">Pick one to save for this day</h2>
          <div className="flex flex-col gap-3">
            {suggestions.map((outfit, index) => {
              const key = outfit.itemIds.join("|");
              return (
                <article key={key} className="rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
                  <p className="mb-3 text-sm font-semibold">{index === 0 ? "Best pick" : `Option ${index + 1}`}</p>
                  <PieceRow pieces={outfit.pieces} />
                  {outfit.positives.length > 0 && (
                    <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">{outfit.positives[0].text}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => save(outfit)}
                    disabled={savingId !== null}
                    className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-800 px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-amber-300 dark:text-neutral-950"
                  >
                    {savingId === key && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
                    Plan this outfit
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}
      <p className="flex items-center justify-center gap-2 text-center text-xs text-neutral-500 dark:text-neutral-400">
        <CalendarDays className="size-4" aria-hidden />
        Planning an outfit won&apos;t add it to your worn history.
      </p>
    </div>
  );
}
