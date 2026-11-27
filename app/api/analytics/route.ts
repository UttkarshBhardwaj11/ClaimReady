import { requireSession } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

const ALLOWED = new Set([
  "evidence_drawer_opened",
  "report_viewed",
  "prep_expanded",
  "stt_used",
  "save_link_copied",
  "swot_viewed",
]);

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const body = await readJson(request);
    if (typeof body.name !== "string" || !ALLOWED.has(body.name)) {
      throw new HttpError(400, "Unknown analytics event.");
    }
    const properties = body.properties && typeof body.properties === "object" && !Array.isArray(body.properties)
      ? (body.properties as Record<string, unknown>)
      : {};
    if (JSON.stringify(properties).length > 2000) throw new HttpError(400, "Event properties are too large.");

    await logSessionEvent(session, body.name, properties);
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
