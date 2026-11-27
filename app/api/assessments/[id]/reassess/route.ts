import { requireSession } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { reassessAssessment } from "@/lib/assessment";
import { getStore } from "@/lib/db";
import { assertSameOrigin, errorResponse, HttpError, json } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const { id } = await context.params;
    const store = getStore();
    const assessment = await store.getAssessment(id);
    if (!assessment) throw new HttpError(404, "Assessment not found.");
    if (assessment.sessionId !== session.id) throw new HttpError(403, "That assessment does not belong to you.");
    if (assessment.status !== "complete") throw new HttpError(409, "Finish the baseline before reassessing.");

    try {
      const created = await reassessAssessment(assessment, session);
      await logSessionEvent(session, "reassessment_started", {
        baseline_assessment_id: assessment.id,
        focus_topic_ids: created.focusTopicIds,
      });
      return json({ assessmentId: created.id });
    } catch (error) {
      throw new HttpError(409, error instanceof Error ? error.message : "Could not start a reassessment.");
    }
  } catch (error) {
    return errorResponse(error);
  }
}
