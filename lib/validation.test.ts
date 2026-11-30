import { test } from "node:test";
import assert from "node:assert/strict";
import { ImportFile, RejectOutfitBody } from "./validation.ts";

const itemIds = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

test("Not this feedback requires a unique, complete outfit and valid context", () => {
  const valid = { item_ids: itemIds, occasion_id: "date", weather: "mild" };
  assert.equal(RejectOutfitBody.safeParse(valid).success, true);
  assert.equal(RejectOutfitBody.safeParse({ ...valid, item_ids: [itemIds[0], itemIds[0], itemIds[2]] }).success, false);
  assert.equal(RejectOutfitBody.safeParse({ ...valid, weather: "freezing" }).success, false);
});

test("backup imports validate outfit rejection references", () => {
  const entry = {
    id: "00000000-0000-4000-8000-000000000004",
    item_ids: itemIds,
    occasion_id: "date",
    weather: "mild",
  };
  assert.equal(ImportFile.safeParse({ outfit_rejections: [entry] }).success, true);
  assert.equal(ImportFile.safeParse({ outfit_rejections: [{ ...entry, item_ids: [itemIds[0], itemIds[0], itemIds[2]] }] }).success, false);
});
