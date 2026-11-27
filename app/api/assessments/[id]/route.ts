import { requireSession } from "@/lib/auth";
import { getRunnerState } from "@/lib/assessment";
import { errorResponse, HttpError, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const state = await getRunnerState(id);
    if (!state) throw new HttpError(404, "Assessment not found.");
    if (state.assessment.sessionId !== session.id) throw new HttpError(403, "That assessment does not belong to you.");
    return json({
      state,
      complete: state.assessment.status === "complete",
      reportUrl: state.assessment.status === "complete" ? `/report/${state.assessment.id}` : null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
