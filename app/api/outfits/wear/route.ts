import { NextResponse } from "next/server";
import { listItems } from "@/lib/db/items";
import { createWorn } from "@/lib/db/outfits";
import { listOccasions } from "@/lib/db/occasions";
import { jsonError, requireLogin } from "@/lib/session";
import { WearBody, firstIssue } from "@/lib/validation";

export async function POST(req: Request) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  const parsed = WearBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);
  try {
    const [items, occasions] = await Promise.all([listItems(auth.userId), listOccasions(auth.userId)]);
    if (parsed.data.item_ids.some((id) => !items.some((item) => item.id === id))) {
      return jsonError("One or more outfit pieces aren't in your closet", 404);
    }
    if (parsed.data.occasion_id && !occasions.some((occasion) => occasion.id === parsed.data.occasion_id)) {
      return jsonError("That occasion isn't in your account", 404);
    }
    return NextResponse.json({ outfit: await createWorn(auth.userId, parsed.data) }, { status: 201 });
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }
}
