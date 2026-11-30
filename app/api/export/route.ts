import { NextResponse } from "next/server";
import { exportAll } from "@/lib/db/backup";
import { jsonError, requireLogin } from "@/lib/session";

// Downloads the closet and recommendation data as JSON. Photos stay in Storage.
export async function GET() {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;
  try {
    const data = await exportAll(auth.userId);
    const day = data.exported_at.slice(0, 10);
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="closet-${day}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return jsonError((e as Error).message, 500);
  }
}
