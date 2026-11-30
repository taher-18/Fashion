import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeRatingFeedback, summarizeRejectionFeedback } from "./rating-feedback.ts";
import type { EngineItem, HistoryEntry } from "./types.ts";

const items: EngineItem[] = [
  {
    id: "tee",
    name: "White tee",
    category: "base",
    subtype: "tee",
    color: "white",
    formality: 2,
    warmth: 1,
    fit: "regular",
    flags: [],
  },
  {
    id: "jeans",
    name: "Dark jeans",
    category: "pants",
    subtype: "jeans",
    color: "dark_blue_denim",
    formality: 3,
    warmth: 2,
    fit: "slim",
    flags: [],
  },
];

test("AI rating feedback contains explicit likes and dislikes, not neutral history", () => {
  const history: HistoryEntry[] = [
    { item_ids: ["tee", "jeans"], rating: 1 },
    { item_ids: ["jeans"], rating: -1 },
    { item_ids: ["tee"], rating: 0 },
    { item_ids: ["unknown"], rating: 1 },
  ];

  assert.deepEqual(summarizeRatingFeedback(history, items), {
    liked: [{ pieces: [
      { name: "White tee", category: "base", subtype: "tee", color: "white" },
      { name: "Dark jeans", category: "pants", subtype: "jeans", color: "dark_blue_denim" },
    ] }],
    disliked: [{ pieces: [{ name: "Dark jeans", category: "pants", subtype: "jeans", color: "dark_blue_denim" }] }],
  });
});

test("AI rating feedback is bounded per reaction", () => {
  const history: HistoryEntry[] = Array.from({ length: 8 }, () => ({ item_ids: ["tee"], rating: 1 }));
  assert.equal(summarizeRatingFeedback(history, items, 3).liked.length, 3);
});

test("AI rejection feedback is bounded and omits pieces no longer in the closet", () => {
  const rejections = [
    { item_ids: ["tee", "jeans", "missing"] },
    { item_ids: ["unknown"] },
  ];
  assert.deepEqual(summarizeRejectionFeedback(rejections, items, 1), [{
    pieces: [
      { name: "White tee", category: "base", subtype: "tee", color: "white" },
      { name: "Dark jeans", category: "pants", subtype: "jeans", color: "dark_blue_denim" },
    ],
  }]);
});
