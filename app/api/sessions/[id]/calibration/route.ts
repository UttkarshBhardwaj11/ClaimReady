import { requireSession } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { companiesFor, isRoleId } from "@/lib/catalog";
import { createAssessmentForSession, getLatestAssessment } from "@/lib/assessment";
import { getStore } from "@/lib/db";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";
import type { RoleId, Seniority } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const { id } = await context.params;
    if (session.id !== id) throw new HttpError(403, "That session does not belong to you.");

    const body = await readJson(request);
    const role = body.role;
    const seniority = body.seniority;
    if (!isRoleId(role)) throw new HttpError(400, "Choose a target role.");
    if (seniority !== "fresher" && seniority !== "career-pivoter") {
      throw new HttpError(400, "Choose a seniority band.");
    }

    let company: string | null = null;
    if (typeof body.company === "string" && body.company.trim().length > 0) {
      const match = companiesFor(role).find((entry) => entry.name === body.company);
      if (!match) throw new HttpError(400, "That company is not in the curated calibration list.");
      company = match.name;
    }

    const store = getStore();
    const updated = await store.updateSession(session.id, {
      targetRole: role as RoleId,
      seniority: seniority as Seniority,
      company,
    });
    if (!updated) throw new HttpError(404, "Session not found.");

    const existing = await getLatestAssessment(session.id);
    if (existing && existing.kind === "baseline") {
      return json({ assessmentId: existing.id, reused: true });
    }

    const assessment = await createAssessmentForSession({
      session: updated,
      kind: "baseline",
      focusTopicIds: [],
    });

    await logSessionEvent(updated, "calibration_selected", {
      target_role: role,
      seniority_band: seniority,
      company_selected_bool: Boolean(company),
      company,
    });

    return json({ assessmentId: assessment.id, reused: false });
  } catch (error) {
    return errorResponse(error);
  }
}
