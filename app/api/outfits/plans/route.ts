import { NextResponse } from "next/server";
import { cairoToday } from "@/lib/db/outfits";
import { PlanValidationError, removePlan, savePlan } from "@/lib/db/plans";
import { isWithinNextSevenDays } from "@/lib/plan-dates";
import { jsonError, requireLogin } from "@/lib/session";
import { firstIssue, PlannedOutfitInput, RemovePlannedOutfitInput } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  const parsed = PlannedOutfitInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);
  if (!isWithinNextSevenDays(parsed.data.planned_on, cairoToday())) {
    return jsonError("You can plan outfits for the next seven days.", 400);
  }
  try {
    const plan = await savePlan(auth.userId, parsed.data);
    return NextResponse.json({ plan });
  } catch (e) {
    return jsonError((e as Error).message, e instanceof PlanValidationError ? 400 : 500);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  const parsed = RemovePlannedOutfitInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);
  if (!isWithinNextSevenDays(parsed.data.planned_on, cairoToday())) {
    return jsonError("You can only remove plans from the next seven days.", 400);
  }
  try {
    await removePlan(auth.userId, parsed.data.planned_on);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }
}
