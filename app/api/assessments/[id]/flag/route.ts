import { requireSession } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { getStore } from "@/lib/db";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

const REASONS = ["wrong_evidence", "level_too_low", "level_too_high", "rubric_unclear", "other"];

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const { id } = await context.params;
    const store = getStore();
    const assessment = await store.getAssessment(id);
    if (!assessment) throw new HttpError(404, "Assessment not found.");
    if (assessment.sessionId !== session.id) throw new HttpError(403, "That assessment does not belong to you.");

    const body = await readJson(request);
    const topicScoreId = body.topicScoreId;
    const reasonCategory = body.reasonCategory;
    if (typeof topicScoreId !== "string") throw new HttpError(400, "Choose the score you want to flag.");
    if (typeof reasonCategory !== "string" || !REASONS.includes(reasonCategory)) {
      throw new HttpError(400, "Choose a reason category.");
    }

    const score = await store.getTopicScore(topicScoreId);
    if (!score || score.assessmentId !== id) throw new HttpError(404, "That score is not part of this assessment.");

    await store.insertFlag({
      assessmentId: id,
      topicScoreId,
      reasonCategory,
      reasonText: typeof body.reasonText === "string" ? body.reasonText.trim().slice(0, 800) : "",
    });

    await logSessionEvent(session, "score_flagged", {
      topic_id: score.topicId,
      assigned_level: score.competenceLevel,
      is_soft_skill: score.kind === "soft",
      reason_category: reasonCategory,
    });

    return json({ flagged: true });
  } catch (error) {
    return errorResponse(error);
  }
}
