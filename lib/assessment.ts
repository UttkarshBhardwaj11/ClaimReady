import { companyFor, effectiveWeights, targetLevel, topicsFor } from "@/lib/catalog";
import { getStore } from "@/lib/db";
import { logEvent } from "@/lib/analytics";
import { selectDiagnosticItems } from "@/lib/diagnostic";
import { evaluateAssessment, LEVEL_LABELS } from "@/lib/evaluate";
import { advanceInterview, buildInterviewPlan, buildSnapshot } from "@/lib/interview";
import {
  buildDelta,
  buildPrepPlan,
  buildScoreRows,
  buildSwot,
  claimedTopicSet,
  computeReadiness,
  type DeltaData,
  type PrepItem,
  type SwotData,
} from "@/lib/report";
import type {
  Assessment,
  AssessmentTopic,
  Claim,
  DiagnosticItem,
  DiagnosticResponse,
  RoleId,
  Session,
  TopicScore,
  Turn,
} from "@/lib/types";
import { nowIso } from "@/lib/db/store";

export type ReportTopic = TopicScore & {
  question: string;
  coachWhy: string | null;
  nextLevel: string;
};

export type ReportBundle = {
  assessment: Assessment;
  session: Session;
  topics: AssessmentTopic[];
  scores: ReportTopic[];
  softScores: ReportTopic[];
  turns: Turn[];
  swot: SwotData;
  swotEnriched: { strengths: ReportTopic[]; blindSpots: ReportTopic[]; unclaimed: ReportTopic[]; lowPriority: ReportTopic[] };
  prep: PrepItem[];
  delta: DeltaData | null;
  baselineAssessment: Assessment | null;
  companyNote: string | null;
  flagsCount: number;
  evidenceVerified: number;
  highPriorityGaps: number;
};

export async function createAssessmentForSession(input: {
  session: Session;
  kind: Assessment["kind"];
  baselineAssessmentId?: string | null;
  focusTopicIds?: string[];
}): Promise<Assessment> {
  const store = getStore();
  const { session, kind } = input;
  if (!session.targetRole || !session.seniority) {
    throw new Error("Session is missing a target role or seniority band.");
  }

  const assessment = await store.createAssessment({
    sessionId: session.id,
    kind,
    baselineAssessmentId: input.baselineAssessmentId ?? null,
    role: session.targetRole,
    seniority: session.seniority,
    company: session.company,
    focusTopicIds: input.focusTopicIds ?? [],
  });

  const weights = effectiveWeights(session.targetRole, session.company);
  const rows: AssessmentTopic[] = topicsFor(session.targetRole).map((topic) => ({
    assessmentId: assessment.id,
    topicId: topic.id,
    label: topic.label,
    weight: weights.get(topic.id) ?? topic.weight,
    targetLevel: targetLevel(topic, session.seniority!),
    curriculumShare: topic.curriculumShare,
    frequencyShare: topic.frequencyShare,
  }));
  await store.insertAssessmentTopics(rows);

  if (kind === "baseline") {
    await store.updateSession(session.id, { status: "active", lastSeenAt: nowIso() });
  }

  return assessment;
}

export async function getLatestAssessment(sessionId: string): Promise<Assessment | null> {
  const assessments = await getStore().listAssessments(sessionId);
  return assessments.at(-1) ?? null;
}

export async function getDiagnosticSelection(
  assessment: Assessment,
  claims: Claim[],
): Promise<DiagnosticItem[]> {
  const store = getStore();
  let excludeItemIds: string[] = [];
  if (assessment.kind === "reassessment" && assessment.baselineAssessmentId) {
    const baselineResponses = await store.listDiagnosticResponses(assessment.baselineAssessmentId);
    excludeItemIds = baselineResponses.map((response) => response.itemId);
  }
  return selectDiagnosticItems(assessment.role, claims, {
    focusTopicIds: assessment.kind === "reassessment" ? assessment.focusTopicIds : undefined,
    excludeItemIds,
    limit: assessment.kind === "reassessment" ? 6 : 12,
  });
}

export type RunnerState = {
  assessment: Assessment;
  session: Session;
  topics: AssessmentTopic[];
  items: Array<Omit<DiagnosticItem, "correctIndex" | "explanation">>;
  responses: DiagnosticResponse[];
  turns: Turn[];
  snapshot: ReturnType<typeof buildSnapshot>;
  diagnosticScore: { correct: number; total: number } | null;
  companyNote: string | null;
};

export async function getRunnerState(assessmentId: string): Promise<RunnerState | null> {
  const store = getStore();
  const assessment = await store.getAssessment(assessmentId);
  if (!assessment) return null;
  const session = await store.getSession(assessment.sessionId);
  if (!session) return null;
  const topics = await store.listAssessmentTopics(assessmentId);
  const responses = await store.listDiagnosticResponses(assessmentId);
  const turns = await store.listTurns(assessmentId);
  const claims = (await store.listClaims(session.id)).filter((claim) => claim.status === "active");
  const items = await getDiagnosticSelection(assessment, claims);
  const plan = buildInterviewPlan(assessment, topics, responses, claims);

  let diagnosticScore: { correct: number; total: number } | null = null;
  if (responses.length > 0) {
    const answered = new Set(responses.map((response) => response.itemId));
    const relevant = items.filter((item) => answered.has(item.id));
    diagnosticScore = {
      correct: responses.filter((response) => response.isCorrect).length,
      total: relevant.length || responses.length,
    };
  }

  return {
    assessment,
    session,
    topics,
    items: items.map(({ correctIndex: _correctIndex, explanation: _explanation, ...item }) => item),
    responses,
    turns,
    snapshot: buildSnapshot(assessment, plan, turns, topics),
    diagnosticScore,
    companyNote: companyFor(assessment.role, assessment.company)?.note ?? null,
  };
}

export async function finalizeAssessment(assessmentId: string): Promise<{
  assessment: Assessment;
  scores: TopicScore[];
  summary: string;
} | null> {
  const store = getStore();
  const assessment = await store.getAssessment(assessmentId);
  if (!assessment) return null;
  if (assessment.status === "complete") {
    return {
      assessment,
      scores: await store.listTopicScores(assessmentId),
      summary: assessment.summary ?? "",
    };
  }

  const session = await store.getSession(assessment.sessionId);
  if (!session) return null;
  const topics = await store.listAssessmentTopics(assessmentId);
  const diagnostic = await store.listDiagnosticResponses(assessmentId);
  const turns = await store.listTurns(assessmentId);
  const claims = (await store.listClaims(session.id)).filter((claim) => claim.status === "active");

  if (turns.length === 0) {
    throw new Error("Cannot finalize an assessment with no interview turns.");
  }

  const evaluation = await evaluateAssessment({
    role: assessment.role,
    seniority: assessment.seniority,
    topics,
    diagnostic,
    turns,
    claims,
  });

  const claimed = claimedTopicSet(assessment.role, claims);
  const rows = buildScoreRows({ assessmentId, topics, evaluation, claimedTopics: claimed });
  const scores = await store.replaceTopicScores(assessmentId, rows);
  const readiness = computeReadiness(scores);

  const updated = await store.updateAssessment(assessmentId, {
    status: "complete",
    completedAt: nowIso(),
    readinessScore: readiness,
    summary: evaluation.summary,
  });
  await store.updateSession(session.id, { status: "complete", lastSeenAt: nowIso() });

  const candidateTurns = turns.filter((turn) => turn.speaker === "candidate");
  const topicsByTurnCount = new Map<string, number>();
  for (const turn of candidateTurns) {
    if (!turn.topicId) continue;
    topicsByTurnCount.set(turn.topicId, (topicsByTurnCount.get(turn.topicId) ?? 0) + 1);
  }
  const fast = scores.filter((score) => score.kind === "technical" && score.competenceLevel >= 4).length;
  const deep = scores.filter((score) => score.kind === "technical" && score.competenceLevel < 3).length;

  await logEvent(session.id, "interview_completed", {
    assessment_id: assessmentId,
    kind: assessment.kind,
    total_turns: candidateTurns.length,
    topics_verified_fast: fast,
    topics_probed_deep: deep,
    skips_count: candidateTurns.filter((turn) => turn.inputMode === "skip").length,
    engine: evaluation.engine,
  });

  if (assessment.kind === "reassessment" && assessment.baselineAssessmentId) {
    const baseline = await store.getAssessment(assessment.baselineAssessmentId);
    const baselineScores = await store.listTopicScores(assessment.baselineAssessmentId);
    const currentMap = new Map(scores.map((score) => [score.topicId, score]));
    const baselineTechnical = baselineScores.filter((score) => score.kind === "technical");
    const baselineReadiness = baseline?.readinessScore ?? computeReadiness(baselineScores);
    const comparable = comparableReadiness(baselineTechnical, scores);
    const highPriority = baselineTechnical.filter((score) => score.priority >= 0.15 && score.competenceLevel < 3);
    const closed = highPriority.filter((score) => (currentMap.get(score.topicId)?.competenceLevel ?? 0) >= 3).length;
    const days = baseline
      ? Math.max(0, Math.round((Date.now() - new Date(baseline.completedAt ?? baseline.startedAt).getTime()) / 86_400_000))
      : 0;

    await logEvent(session.id, "reassessment_completed", {
      assessment_id: assessmentId,
      days_since_baseline: days,
      score_delta: Math.round((comparable - baselineReadiness) * 10) / 10,
      gaps_closed_count: closed,
    });
  }

  return { assessment: updated!, scores, summary: evaluation.summary };
}

export function comparableReadiness(baselineScores: TopicScore[], currentScores: TopicScore[]): number {
  const baselineTechnical = baselineScores.filter((score) => score.kind === "technical");
  const currentMap = new Map(currentScores.filter((score) => score.kind === "technical").map((score) => [score.topicId, score]));
  const totalWeight = baselineTechnical.reduce((sum, score) => sum + score.weight, 0);
  if (totalWeight <= 0) return 0;
  const weighted = baselineTechnical.reduce((sum, score) => {
    const level = currentMap.get(score.topicId)?.competenceLevel ?? score.competenceLevel;
    return sum + (level / 5) * 100 * score.weight;
  }, 0);
  return Math.round((weighted / totalWeight) * 10) / 10;
}

function enrichScores(scores: TopicScore[], turns: Turn[]): ReportTopic[] {
  const turnMap = new Map(turns.map((turn) => [turn.id, turn]));
  return scores.map((score) => {
    const turn = score.evidenceTurnId ? turnMap.get(score.evidenceTurnId) : undefined;
    let question = "";
    let coachWhy: string | null = null;
    if (turn) {
      const coach = [...turns]
        .filter((entry) => entry.speaker === "coach" && entry.turnNumber < turn.turnNumber)
        .sort((a, b) => b.turnNumber - a.turnNumber)[0];
      question = coach?.content ?? "";
      coachWhy = coach?.coachNote ?? null;
    } else if (score.evidenceQuote.startsWith("Objective check")) {
      question = "Objective diagnostic check";
      coachWhy = "Knowledge is not competency; this item only establishes your baseline recognition and concept level.";
    }
    return {
      ...score,
      question,
      coachWhy,
      nextLevel: LEVEL_LABELS[Math.min(5, Math.round(score.competenceLevel) + 1)] ?? "Depth",
    };
  });
}

export async function getReportBundle(assessmentId: string): Promise<ReportBundle | null> {
  const store = getStore();
  let assessment = await store.getAssessment(assessmentId);
  if (!assessment) return null;

  if (assessment.status !== "complete") {
    await finalizeAssessment(assessmentId);
    assessment = await store.getAssessment(assessmentId);
    if (!assessment) return null;
  }

  const session = await store.getSession(assessment.sessionId);
  if (!session) return null;
  const topics = await store.listAssessmentTopics(assessmentId);
  const scores = await store.listTopicScores(assessmentId);
  const turns = await store.listTurns(assessmentId);
  const claims = (await store.listClaims(session.id)).filter((claim) => claim.status === "active");
  const flags = await store.listFlags(assessmentId);
  const claimed = claimedTopicSet(assessment.role, claims);
  const swot = buildSwot(scores, claimed);

  const technical = scores.filter((score) => score.kind === "technical");
  const soft = scores.filter((score) => score.kind === "soft");
  const enriched = enrichScores(technical, turns);
  const enrichedSoft = enrichScores(soft, turns);
  const byId = new Map(enriched.map((score) => [score.topicId, score]));
  const enrichSwot = (list: TopicScore[]) =>
    list.map((score) => byId.get(score.topicId)).filter((score): score is ReportTopic => Boolean(score));

  let delta: DeltaData | null = null;
  let baselineAssessment: Assessment | null = null;
  if (assessment.kind === "reassessment" && assessment.baselineAssessmentId) {
    baselineAssessment = await store.getAssessment(assessment.baselineAssessmentId);
    const baselineScores = await store.listTopicScores(assessment.baselineAssessmentId);
    const baselineReadiness = baselineAssessment?.readinessScore ?? computeReadiness(baselineScores);
    delta = buildDelta({
      baselineScores,
      currentScores: scores,
      baselineReadiness,
      currentReadiness: comparableReadiness(baselineScores, scores),
    });
  }

  const prep = buildPrepPlan(scores, assessment.role, claims);
  const company = companyFor(assessment.role, assessment.company);

  return {
    assessment,
    session,
    topics,
    scores: enriched,
    softScores: enrichedSoft,
    turns,
    swot,
    swotEnriched: {
      strengths: enrichSwot(swot.strengths),
      blindSpots: enrichSwot(swot.blindSpots),
      unclaimed: enrichSwot(swot.unclaimed),
      lowPriority: enrichSwot(swot.lowPriority),
    },
    prep,
    delta,
    baselineAssessment,
    companyNote: company?.note ?? null,
    flagsCount: flags.length,
    evidenceVerified: scores.filter((score) => score.evidenceTurnId || score.evidenceQuote.startsWith("Objective check")).length,
    highPriorityGaps: scores.filter((score) => score.kind === "technical" && score.priority >= 0.15).length,
  };
}

export async function startInterviewAfterDiagnostic(
  assessment: Assessment,
  session: Session,
): Promise<RunnerState | null> {
  const store = getStore();
  const topics = await store.listAssessmentTopics(assessment.id);
  const diagnostic = await store.listDiagnosticResponses(assessment.id);
  const turns = await store.listTurns(assessment.id);
  const claims = (await store.listClaims(session.id)).filter((claim) => claim.status === "active");

  await store.updateAssessment(assessment.id, { status: "interview" });

  if (turns.length === 0) {
    await advanceInterview({
      assessment: { ...assessment, status: "interview" },
      topics,
      diagnostic,
      claims,
      turns,
      answer: null,
      store,
    });
  }

  return getRunnerState(assessment.id);
}

export async function reassessAssessment(
  baselineAssessment: Assessment,
  session: Session,
): Promise<Assessment> {
  const store = getStore();
  const baselineScores = await store.listTopicScores(baselineAssessment.id);
  const gaps = baselineScores
    .filter((score) => score.kind === "technical" && score.gapSize > 0)
    .sort((a, b) => b.priority - a.priority || b.weight - a.weight)
    .slice(0, 3);

  if (gaps.length === 0) {
    throw new Error("No open gaps to reassess — your baseline cleared the target levels.");
  }

  return createAssessmentForSession({
    session,
    kind: "reassessment",
    baselineAssessmentId: baselineAssessment.id,
    focusTopicIds: gaps.map((score) => score.topicId),
  });
}
