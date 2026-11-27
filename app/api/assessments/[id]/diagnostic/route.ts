import { requireSession } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { getDiagnosticSelection, startInterviewAfterDiagnostic } from "@/lib/assessment";
import { getStore } from "@/lib/db";
import { scoreDiagnostic } from "@/lib/diagnostic";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";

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
    if (assessment.status !== "diagnostic") throw new HttpError(409, "This diagnostic has already been submitted.");

    const body = await readJson(request);
    const answersRaw = body.answers;
    if (!answersRaw || typeof answersRaw !== "object" || Array.isArray(answersRaw)) {
      throw new HttpError(400, "Answers are required.");
    }
    const answers: Record<string, number> = {};
    for (const [key, value] of Object.entries(answersRaw as Record<string, unknown>)) {
      if (typeof value === "number" && Number.isInteger(value)) answers[key] = value;
    }

    const claims = (await store.listClaims(session.id)).filter((claim) => claim.status === "active");
    const items = await getDiagnosticSelection(assessment, claims);
    if (items.length === 0) throw new HttpError(500, "No diagnostic items are available for this role.");

    const missing = items.filter((item) => !(item.id in answers));
    if (missing.length > 0) {
      throw new HttpError(400, `Answer all ${items.length} items before starting the interview.`);
    }

    const responses = scoreDiagnostic(id, items, answers);
    await store.insertDiagnosticResponses(responses);

    const correct = responses.filter((response) => response.isCorrect).length;
    const durationSec = typeof body.durationSec === "number" ? Math.max(0, Math.round(body.durationSec)) : 0;

    await logSessionEvent(session, "objective_test_completed", {
      score_pct: Math.round((correct / items.length) * 100),
      duration_sec: durationSec,
      items_skipped: 0,
      assessment_kind: assessment.kind,
    });

    const state = await startInterviewAfterDiagnostic(assessment, session);
    if (!state) throw new HttpError(500, "Could not start the interview.");

    return json({ state });
  } catch (error) {
    return errorResponse(error);
  }
}
