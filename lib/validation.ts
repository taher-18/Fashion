import { z } from "zod";
import { CATEGORIES, COLORS, FITS, FLAGS, WEATHERS } from "./types.ts";

export const PHOTO_PATH_RE = /^(?:[0-9a-f-]{36}\/)?items\/[0-9a-f-]{36}\.jpg$/;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null));

export const ItemInput = z.object({
  name: z.string().trim().min(1, "Give it a name").max(80),
  brand: optionalText(60),
  category: z.enum(CATEGORIES),
  subtype: z
    .string()
    .trim()
    .min(1, "Pick a type")
    .max(40)
    .transform((s) => s.toLowerCase().replace(/[\s-]+/g, "_")),
  color: z.enum(COLORS),
  formality: z.number().int().min(1).max(5),
  warmth: z.number().int().min(1).max(5),
  fit: z.enum(FITS).nullable(),
  flags: z
    .array(z.enum(FLAGS))
    .max(FLAGS.length)
    .transform((a) => [...new Set(a)]),
  notes: optionalText(500),
  photo_path: z.string().regex(PHOTO_PATH_RE).nullable(),
  in_wash: z.boolean(),
  needs_confirm: z.boolean(),
});

export const ItemCreate = ItemInput.extend({
  photo_path: z.string().regex(PHOTO_PATH_RE).nullable().default(null),
  in_wash: z.boolean().default(false),
  needs_confirm: z.boolean().default(false),
});

export const ItemPatch = ItemInput.partial().strict();

export const Uuid = z.uuid();
export const OCCASION_ID_RE = /^[a-z0-9_]{1,40}$/;

/** First readable problem from a zod error, for showing in the UI. */
export function firstIssue(err: z.ZodError): string {
  const i = err.issues[0];
  if (!i) return "Invalid input";
  const field = i.path.join(".");
  return field ? `${field}: ${i.message}` : i.message;
}

export const SuggestBody = z.object({
  occasion_id: z.string().min(1).max(40),
  weather: z.enum(WEATHERS),
  anchor_id: z.uuid().nullable().optional(),
  limit: z.number().int().min(1).max(10).optional(),
});

export const WearBody = z.object({
  item_ids: z.array(z.uuid()).min(1).max(12),
  occasion_id: z.string().min(1).max(40).nullable(),
  weather: z.enum(WEATHERS).nullable(),
});

export const RejectOutfitBody = z.object({
  item_ids: z.array(z.uuid()).min(3).max(12).refine((ids) => new Set(ids).size === ids.length, "Pieces must be unique"),
  occasion_id: z.string().regex(OCCASION_ID_RE),
  weather: z.enum(WEATHERS),
}).strict();

export const RateBody = z.object({ rating: z.union([z.literal(-1), z.literal(0), z.literal(1)]) });

const PlannedDate = z.iso.date();

export const PlannedOutfitInput = z.object({
  planned_on: PlannedDate,
  item_ids: z.array(z.uuid()).min(1).max(12).transform((ids) => [...new Set(ids)]),
  occasion_id: z.string().regex(OCCASION_ID_RE),
  weather: z.enum(WEATHERS),
}).strict();

export const RemovePlannedOutfitInput = z.object({ planned_on: PlannedDate }).strict();

export const ProfilePreferencesInput = z.object({
  favorite_colors: z.array(z.enum(COLORS)).max(COLORS.length).transform((values) => [...new Set(values)]),
  preferred_fits: z.array(z.enum(FITS)).max(FITS.length).transform((values) => [...new Set(values)]),
  avoid_item_ids: z.array(z.uuid()).max(200).transform((values) => [...new Set(values)]),
  avoid_subtypes: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9_]{1,40}$/)).max(100).transform((values) => [...new Set(values)]),
  default_occasion_id: z.string().regex(OCCASION_ID_RE).nullable(),
  default_weather: z.enum(WEATHERS).nullable(),
}).strict();

export const DisplayNameInput = z.string().trim().min(1, "Give it a name").max(60);

export const OccasionInput = z.object({
  id: z.string().regex(OCCASION_ID_RE).optional(),
  label: z.string().trim().min(1, "Give it a name").max(60),
  target_formality: z.number().min(1).max(5).multipleOf(0.5),
  strict: z.boolean(),
  indoor: z.boolean(),
  notes: optionalText(200),
});

/** Accepts the app's own export file, or the seed format ({ items: [...] } without ids). */
export const ImportFile = z.object({
  occasions: z
    .array(
      OccasionInput.extend({
        id: z.string().regex(OCCASION_ID_RE),
        sort_order: z.number().int().optional(),
      }),
    )
    .optional(),
  items: z
    .array(
      ItemCreate.extend({
        id: z.uuid().optional(),
        created_at: z.string().optional(),
        photo_path: z.string().regex(PHOTO_PATH_RE).nullable().optional().catch(null),
      }),
    )
    .max(2000)
    .optional(),
  outfits_worn: z
    .array(
      z.object({
        id: z.uuid(),
        item_ids: z.array(z.uuid()).min(1).max(12),
        occasion_id: z.string().nullable(),
        weather: z.enum(WEATHERS).nullable(),
        rating: z.union([z.literal(-1), z.literal(0), z.literal(1)]).nullable(),
        worn_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        created_at: z.string().optional(),
      }),
    )
    .max(10000)
    .optional(),
  outfit_plans: z
    .array(
      z.object({
        planned_on: z.iso.date(),
        item_ids: z.array(z.uuid()).min(1).max(12),
        occasion_id: z.string().regex(OCCASION_ID_RE),
        weather: z.enum(WEATHERS),
        created_at: z.string().optional(),
      }),
    )
    .max(10000)
    .optional(),
  outfit_rejections: z
    .array(
      z.object({
        id: z.uuid(),
        item_ids: z.array(z.uuid()).min(3).max(12).refine((ids) => new Set(ids).size === ids.length),
        occasion_id: z.string().regex(OCCASION_ID_RE),
        weather: z.enum(WEATHERS),
        created_at: z.string().optional(),
      }),
    )
    .max(10000)
    .optional(),
});
