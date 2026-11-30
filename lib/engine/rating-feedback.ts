import type { EngineItem, HistoryEntry } from "./types.ts";

export type RatedPieceFeedback = Pick<EngineItem, "name" | "category" | "subtype" | "color">;
export type RatedOutfitFeedback = { pieces: RatedPieceFeedback[] };
export type RatingFeedback = { liked: RatedOutfitFeedback[]; disliked: RatedOutfitFeedback[] };
export type RejectionFeedback = RatedOutfitFeedback[];

type FeedbackItem = Pick<EngineItem, "id" | "name" | "category" | "subtype" | "color">;
type RejectionEntry = { item_ids: string[] };

/** Summarize only explicit thumbs-up/down history for the AI chooser. */
export function summarizeRatingFeedback(history: HistoryEntry[], items: FeedbackItem[], limit = 6): RatingFeedback {
  const byId = new Map(items.map((item) => [item.id, item]));
  const feedback: RatingFeedback = { liked: [], disliked: [] };
  for (const entry of history) {
    if (entry.rating !== 1 && entry.rating !== -1) continue;
    const pieces = entry.item_ids.flatMap((id) => {
      const item = byId.get(id);
      return item
        ? [{ name: item.name, category: item.category, subtype: item.subtype, color: item.color }]
        : [];
    });
    if (pieces.length === 0) continue;
    const group = entry.rating === 1 ? feedback.liked : feedback.disliked;
    if (group.length < limit) group.push({ pieces });
  }
  return feedback;
}

/** Describe recent Not this feedback without sending photos or stale closet ids. */
export function summarizeRejectionFeedback(
  rejections: RejectionEntry[],
  items: FeedbackItem[],
  limit = 6,
): RejectionFeedback {
  const byId = new Map(items.map((item) => [item.id, item]));
  return rejections.slice(0, limit).flatMap((entry) => {
    const pieces = entry.item_ids.flatMap((id) => {
      const item = byId.get(id);
      return item
        ? [{ name: item.name, category: item.category, subtype: item.subtype, color: item.color }]
        : [];
    });
    return pieces.length ? [{ pieces }] : [];
  });
}
