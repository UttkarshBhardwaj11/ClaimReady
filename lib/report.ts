import { topicFor, ROLE_META } from "@/lib/catalog";
import { claimTopicIds } from "@/lib/resume/claims";
import { LEVEL_LABELS, SOFT_LABELS, levelUpGuidance, type Evaluation, type SoftDimension } from "@/lib/evaluate";
import type { NewTopicScore } from "@/lib/db/store";
import type { AssessmentTopic, Claim, RoleId, TopicScore } from "@/lib/types";

export type SwotData = {
  strengths: TopicScore[];
  blindSpots: TopicScore[];
  unclaimed: TopicScore[];
  lowPriority: TopicScore[];
};

export type PrepItem = {
  topicId: string;
  label: string;
  currentLevel: number;
  targetLevel: number;
  weight: number;
  gapSize: number;
  priority: number;
  what: string;
  why: string;
  how: string;
  drill: string;
  checklist: string[];
  anchor: string | null;
};

export type DeltaTopic = {
  topicId: string;
  label: string;
  baselineLevel: number | null;
  currentLevel: number;
  targetLevel: number;
  delta: number;
  closed: boolean;
  remainingPriority: number;
};

export type DeltaData = {
  baselineReadiness: number;
  currentReadiness: number;
  scoreDelta: number;
  topics: DeltaTopic[];
  gapsClosedCount: number;
  highPriorityGaps: number;
  cccrCount: number;
};

export function computeReadiness(scores: TopicScore[]): number {
  const technical = scores.filter((score) => score.kind === "technical");
  const totalWeight = technical.reduce((sum, score) => sum + score.weight, 0);
  if (totalWeight <= 0) return 0;
  const weighted = technical.reduce((sum, score) => sum + (score.competenceLevel / 5) * 100 * score.weight, 0);
  return Math.round((weighted / totalWeight) * 10) / 10;
}

export function claimedTopicSet(role: RoleId, claims: Claim[]): Set<string> {
  const set = new Set<string>();
  for (const claim of claims) {
    for (const topicId of claimTopicIds(claim.label, claim.detail, role)) set.add(topicId);
  }
  return set;
}

export function buildSwot(scores: TopicScore[], claimedTopics: Set<string>): SwotData {
  const technical = scores.filter((score) => score.kind === "technical");
  const swot: SwotData = { strengths: [], blindSpots: [], unclaimed: [], lowPriority: [] };

  for (const score of technical) {
    const highWeight = score.weight >= 0.1;
    if (score.gapSize > 0 && score.priority >= 0.15) {
      swot.blindSpots.push(score);
    } else if (score.competenceLevel >= 3.5 && highWeight) {
      swot.strengths.push(score);
    } else if (score.competenceLevel >= 3 && !claimedTopics.has(score.topicId)) {
      swot.unclaimed.push(score);
    } else if (score.competenceLevel >= 3) {
      swot.strengths.push(score);
    } else {
      swot.lowPriority.push(score);
    }
  }

  return swot;
}

export function buildPrepPlan(
  scores: TopicScore[],
  role: RoleId,
  claims: Claim[],
  limit = 3,
): PrepItem[] {
  const gaps = scores
    .filter((score) => score.kind === "technical" && score.gapSize > 0)
    .sort((a, b) => b.priority - a.priority || b.weight - a.weight)
    .slice(0, limit);

  return gaps.map((score) => {
    const catalogTopic = topicFor(role, score.topicId);
    const matchingClaims = claims.filter((claim) =>
      claimTopicIds(claim.label, claim.detail, role).includes(score.topicId),
    );
    const anchor = matchingClaims.find((claim) => claim.kind === "project") ?? matchingClaims[0] ?? null;
    const level = Math.round(score.competenceLevel);
    const target = Math.round(score.targetLevel);
    const scenario = catalogTopic?.scenarios[0] ?? "a project where this topic mattered";

    return {
      topicId: score.topicId,
      label: score.label,
      currentLevel: score.competenceLevel,
      targetLevel: score.targetLevel,
      weight: score.weight,
      gapSize: score.gapSize,
      priority: score.priority,
      what: `Move from ${LEVEL_LABELS[Math.min(5, Math.max(1, level))]} (${score.competenceLevel.toFixed(1)}) to ${LEVEL_LABELS[Math.min(5, target)]} (${target}) on ${score.label}.`,
      why: `${score.label} carries ${(score.weight * 100).toFixed(1)}% of the market weight for ${ROLE_META[role].label} (0.4 curriculum + 0.6 interview frequency), and your evidence is ${score.gapSize.toFixed(1)} level(s) below the target band.`,
      how: anchor
        ? `Use “${anchor.label}” as the example you already have. Rehearse the inputs, the constraint you faced, the decision you made, and the outcome — no new claims needed.`
        : `Use a real project you discussed in the interview. If you do not have one, say so and explain how you would approach it; do not add anything to your resume you cannot evidence.`,
      drill: `Practice prompt: ${scenario}. Answer in 90 seconds, then again in 45 seconds with the same structure.`,
      checklist: [
        "Name the constraint and the alternative you rejected.",
        level <= 2
          ? "Explain the mechanism in plain language before the example."
          : "Quantify the outcome or the trade-off with a real number or concrete comparison.",
        "Finish with what you would do differently next time.",
      ],
      anchor: anchor?.label ?? null,
    };
  });
}

export function buildScoreRows(input: {
  assessmentId: string;
  topics: AssessmentTopic[];
  evaluation: Evaluation;
  claimedTopics: Set<string>;
}): NewTopicScore[] {
  const { assessmentId, topics, evaluation, claimedTopics } = input;
  const topicMeta = new Map(topics.map((topic) => [topic.topicId, topic]));
  const rows: NewTopicScore[] = [];

  for (const evaluated of evaluation.topics) {
    const meta = topicMeta.get(evaluated.topicId);
    if (!meta) continue;
    const gap = Math.max(0, meta.targetLevel - evaluated.level);
    rows.push({
      assessmentId,
      topicId: evaluated.topicId,
      label: meta.label,
      kind: "technical",
      competenceLevel: evaluated.level,
      weight: meta.weight,
      gapSize: Math.round(gap * 10) / 10,
      priority: Math.round(meta.weight * gap * 1000) / 1000,
      evidenceTurnId: evaluated.evidenceTurnId,
      evidenceQuote: evaluated.evidenceQuote,
      rubricNote: evaluated.rubricNote,
      targetLevel: meta.targetLevel,
    });
  }

  for (const soft of evaluation.soft) {
    rows.push({
      assessmentId,
      topicId: `soft:${soft.dimension}`,
      label: SOFT_LABELS[soft.dimension as SoftDimension] ?? soft.dimension,
      kind: "soft",
      competenceLevel: soft.level,
      weight: 0,
      gapSize: 0,
      priority: 0,
      evidenceTurnId: soft.evidenceTurnId,
      evidenceQuote: soft.evidenceQuote,
      rubricNote: soft.rubricNote,
      targetLevel: 4,
    });
  }

  // `claimedTopics` is intentionally accepted here so future scoring tweaks can
  // mark unclaimed assets without re-deriving claims. Keep the parameter honest.
  void claimedTopics;
  return rows;
}

export function buildDelta(input: {
  baselineScores: TopicScore[];
  currentScores: TopicScore[];
  baselineReadiness: number;
  currentReadiness: number;
}): DeltaData {
  const { baselineScores, currentScores, baselineReadiness, currentReadiness } = input;
  const baselineMap = new Map(baselineScores.filter((score) => score.kind === "technical").map((score) => [score.topicId, score]));
  const currentTechnical = currentScores.filter((score) => score.kind === "technical");

  const topics: DeltaTopic[] = currentTechnical.map((current) => {
    const baseline = baselineMap.get(current.topicId);
    const baselineLevel = baseline ? baseline.competenceLevel : null;
    const delta = baselineLevel === null ? 0 : Math.round((current.competenceLevel - baselineLevel) * 10) / 10;
    const closed = baselineLevel !== null && baselineLevel < 3 && current.competenceLevel >= 3;
    return {
      topicId: current.topicId,
      label: current.label,
      baselineLevel,
      currentLevel: current.competenceLevel,
      targetLevel: current.targetLevel,
      delta,
      closed,
      remainingPriority: current.priority,
    };
  });

  const highPriority = baselineScores.filter(
    (score) => score.kind === "technical" && score.priority >= 0.15 && score.competenceLevel < 3,
  );
  const currentMap = new Map(currentTechnical.map((score) => [score.topicId, score]));
  const cccrCount = highPriority.filter((score) => (currentMap.get(score.topicId)?.competenceLevel ?? 0) >= 3).length;

  return {
    baselineReadiness,
    currentReadiness,
    scoreDelta: Math.round((currentReadiness - baselineReadiness) * 10) / 10,
    topics,
    gapsClosedCount: topics.filter((topic) => topic.closed).length,
    highPriorityGaps: highPriority.length,
    cccrCount,
  };
}

export function nextLevelNote(level: number, topicLabel: string): string {
  return levelUpGuidance(topicLabel, Math.min(5, Math.round(level)));
}

export function swotEmptyCopy(quadrant: keyof SwotData): string {
  if (quadrant === "strengths") return "No high-weight strength cleared the evidence bar yet. That is a starting point, not a verdict.";
  if (quadrant === "blindSpots") return "No critical blind spot crossed the weight x gap threshold. Keep the strengths warm.";
  if (quadrant === "unclaimed") return "Nothing demonstrated outside your resume yet. Add unstated skills to test next time.";
  return "No low-priority gaps recorded.";
}
