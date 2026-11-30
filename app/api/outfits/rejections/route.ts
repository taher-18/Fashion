import { NextResponse } from "next/server";
import { listItems } from "@/lib/db/items";
import { listOccasions } from "@/lib/db/occasions";
import { recordRejection } from "@/lib/db/rejections";
import { jsonError, requireLogin } from "@/lib/session";
import { firstIssue, RejectOutfitBody } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  const parsed = RejectOutfitBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);

  try {
    const [items, occasions] = await Promise.all([listItems(auth.userId), listOccasions(auth.userId)]);
    const selected = parsed.data.item_ids.map((id) => items.find((item) => item.id === id));
    if (selected.some((item) => !item)) {
      return jsonError("One or more outfit pieces aren't in your closet", 404);
    }
    if (selected.some((item) => item!.in_wash || item!.needs_confirm)) {
      return jsonError("Only available, confirmed outfits can be rejected", 400);
    }
    const categories = new Set(selected.map((item) => item!.category));
    if (!categories.has("base") || !categories.has("pants") || !categories.has("shoes")) {
      return jsonError("That doesn't look like a complete outfit", 400);
    }
    if (!occasions.some((occasion) => occasion.id === parsed.data.occasion_id)) {
      return jsonError("That occasion isn't in your account", 404);
    }
    return NextResponse.json({ rejection: await recordRejection(auth.userId, parsed.data) }, { status: 201 });
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }
}
