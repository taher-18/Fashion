import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { deleteExpiredAccounts } from "@/lib/db/accountCleanup";

function isAuthorized(request: Request, secret: string): boolean {
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const expectedBytes = Buffer.from(secret);
  const providedBytes = Buffer.from(provided);
  return expectedBytes.length === providedBytes.length && timingSafeEqual(expectedBytes, providedBytes);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Account cleanup isn't configured." }, { status: 500 });
  if (!isAuthorized(request, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const result = await deleteExpiredAccounts();
    return NextResponse.json(result, { status: result.failed ? 500 : 200 });
  } catch (e) {
    console.error("Scheduled account cleanup failed:", (e as Error).message);
    return NextResponse.json({ error: "Account cleanup failed." }, { status: 500 });
  }
}
