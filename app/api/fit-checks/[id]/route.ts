import { z } from "zod";
import { deleteFitCheck } from "@/lib/db/fitChecks";
import { jsonError, requireLogin } from "@/lib/session";

const Uuid = z.uuid();

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireLogin();
  if ("response" in auth) return auth.response;

  const { id } = await params;
  if (!Uuid.safeParse(id).success) return jsonError("Unknown fit check", 404);
  try {
    if (!(await deleteFitCheck(auth.userId, id))) return jsonError("Fit check not found", 404);
    return Response.json({ ok: true });
  } catch (e) {
    return jsonError((e as Error).message || "Couldn't delete this fit check.", 500);
  }
}
