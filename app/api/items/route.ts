import { NextResponse } from "next/server";
import { createItem, listItems } from "@/lib/db/items";
import { assertPhotoPathsOwned } from "@/lib/db/storage";
import { jsonError, requireLogin } from "@/lib/session";
import { ItemCreate, firstIssue } from "@/lib/validation";

export async function GET() {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ items: await listItems(auth.userId) });
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }
}

export async function POST(req: Request) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  const parsed = ItemCreate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(firstIssue(parsed.error), 400);
  try {
    if (parsed.data.photo_path) await assertPhotoPathsOwned(auth.userId, [parsed.data.photo_path]);
    return NextResponse.json({ item: await createItem(auth.userId, parsed.data) }, { status: 201 });
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }
}
