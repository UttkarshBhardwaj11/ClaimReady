import { requireSession } from "@/lib/auth";
import { appOrigin, errorResponse, HttpError, json } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    if (session.id !== id) throw new HttpError(403, "That session does not belong to you.");
    return json({ url: `${appOrigin(request)}/s/${session.token}` });
  } catch (error) {
    return errorResponse(error);
  }
}
