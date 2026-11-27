import { clearSessionCookie, requireSession } from "@/lib/auth";
import { logEvent } from "@/lib/analytics";
import { getStore } from "@/lib/db";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const { id } = await context.params;
    if (session.id !== id) throw new HttpError(403, "That session does not belong to you.");

    const body = await readJson(request);
    if (body.confirm !== "DELETE") {
      throw new HttpError(400, 'Type DELETE to confirm permanent deletion.');
    }

    await getStore().deleteSession(session.id);
    await clearSessionCookie();
    await logEvent(null, "session_deleted", { had_resume: Boolean(session.resumeFilename) });

    return json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
