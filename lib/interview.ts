import { topicFor, topicMapFor } from "@/lib/catalog";
import { diagnosticLevels } from "@/lib/diagnostic";
import { sanitizeCoachText, scoreAnswer } from "@/lib/evaluate";
import { claimTopicIds } from "@/lib/resume/claims";
import type { ClaimReadyStore, NewTurn } from "@/lib/db/store";
import type {
  Assessment,
  AssessmentTopic,
  Claim,
  DiagnosticResponse,
  InputMode,
  RoleTopic,
  Turn,
} from "@/lib/types";

export type InterviewPlan = {
  topicIds: string[];
  maxCoachTurns: number;
  maxCandidateTurns: number;
};

export type InterviewSnapshot = {
  currentTopicId: string | null;
  currentTopicLabel: string | null;
  awaitingAnswer: boolean;
  probeDepth: number;
  turnsUsed: number;
  maxTurns: number;
  done: boolean;
  topics: Array<{ topicId: string; label: string; status: "pending" | "active" | "done" }>;
};

export type AdvanceResult = {
  coachTurn: Turn | null;
  snapshot: InterviewSnapshot;
  done: boolean;
};

type TopicState = {
  done: boolean;
  bestLevel: number;
  candidateTurns: number;
  coachTurns: number;
};

function scenarioFor(topic: RoleTopic, kind: Assessment["kind"], index: number): string {
  const offset = kind === "reassessment" ? 1 : 0;
  return topic.scenarios[(offset + index) % topic.scenarios.length];
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function buildInterviewPlan(
  assessment: Assessment,
  topics: AssessmentTopic[],
  diagnostic: DiagnosticResponse[],
  claims: Claim[],
): InterviewPlan {
  if (assessment.kind === "reassessment") {
    const focus = assessment.focusTopicIds.length > 0 ? assessment.focusTopicIds : topics.map((topic) => topic.topicId);
    return {
      topicIds: focus.slice(0, 3),
      maxCoachTurns: 10,
      maxCandidateTurns: 8,
    };
  }

  const diag = diagnosticLevels(assessment.role, diagnostic);
  const claimed = new Set<string>();
  for (const claim of claims) {
    for (const topicId of claimTopicIds(claim.label, claim.detail, assessment.role)) claimed.add(topicId);
  }

  const ranked = [...topics].sort((a, b) => {
    const aMissed = diag.get(a.topicId) === 1 ? 1 : 0;
    const bMissed = diag.get(b.topicId) === 1 ? 1 : 0;
    if (aMissed !== bMissed) return bMissed - aMissed;
    const aClaimed = claimed.has(a.topicId) ? 1 : 0;
    const bClaimed = claimed.has(b.topicId) ? 1 : 0;
    if (aClaimed !== bClaimed) return bClaimed - aClaimed;
    return b.weight - a.weight;
  });

  return {
    topicIds: ranked.slice(0, 6).map((topic) => topic.topicId),
    maxCoachTurns: 20,
    maxCandidateTurns: 18,
  };
}

function topicState(
  topicId: string,
  turns: Turn[],
  diagnostic: DiagnosticResponse[],
  role: Assessment["role"],
): TopicState {
  const catalogTopic = topicFor(role, topicId);
  const keywords = catalogTopic?.keywords ?? [];
  const diag = diagnosticLevels(role, diagnostic).get(topicId) ?? 1;
  const coachTurns = turns.filter((turn) => turn.speaker === "coach" && turn.topicId === topicId);
  const candidateTurns = turns.filter(
    (turn) => turn.speaker === "candidate" && turn.topicId === topicId && turn.inputMode !== "skip",
  );
  const skipped = turns.some((turn) => turn.speaker === "candidate" && turn.topicId === topicId && turn.inputMode === "skip");

  if (skipped) {
    return { done: true, bestLevel: diag, candidateTurns: candidateTurns.length, coachTurns: coachTurns.length };
  }

  let prior = diag;
  let best = diag;
  for (const turn of candidateTurns) {
    const scored = scoreAnswer(turn.content, keywords, prior);
    prior = Math.max(prior, scored.level);
    best = Math.max(best, scored.level);
  }

  const done =
    best >= 4 ||
    (best >= 3 && candidateTurns.length >= 2) ||
    candidateTurns.length >= 4 ||
    (best <= 2 && candidateTurns.length >= 3);

  return { done, bestLevel: best, candidateTurns: candidateTurns.length, coachTurns: coachTurns.length };
}

function findAnchor(claims: Claim[], role: Assessment["role"], topicId: string): Claim | null {
  const matches = claims.filter((claim) => claimTopicIds(claim.label, claim.detail, role).includes(topicId));
  return matches.find((claim) => claim.kind === "project") ?? matches[0] ?? null;
}

function openingFor(
  assessment: Assessment,
  topic: RoleTopic,
  anchor: Claim | null,
  diagnosticMissed: boolean,
  variantIndex: number,
): string {
  const scenario = scenarioFor(topic, assessment.kind, variantIndex);
  const claimPhrase = anchor ? `You mentioned “${anchor.label}”. ` : "";

  if (diagnosticMissed) {
    return `${claimPhrase}Let's start with ${topic.label}. In your own words, how does it work, and where does it usually break?`;
  }

  return `${claimPhrase}Let's talk about ${topic.label}. ${capitalize(scenario)} — walk me through what you actually did: the inputs, the decision you made, and the outcome.${
    anchor ? "" : " Use a real example if you have one; if not, say so and we'll work through how you'd approach it."
  }`;
}

function probeFor(
  topic: RoleTopic,
  assessment: Assessment,
  level: number,
  candidateTurns: number,
  diagnosticMissed: boolean,
  variantIndex: number,
): { content: string; depth: number } {
  if (diagnosticMissed && candidateTurns === 1) {
    return {
      content: `Before we go deeper, how would you explain ${topic.label} to a smart colleague who has never used it?`,
      depth: 1,
    };
  }
  if (level <= 2) {
    const scenario = scenarioFor(topic, assessment.kind, variantIndex + 1);
    return {
      content: `Let's make it concrete: ${scenario}. What would you check or do first, and why?`,
      depth: candidateTurns,
    };
  }
  if (level === 3) {
    return {
      content: `Good — that gives me a concrete picture. What trade-offs did you weigh there, and which constraint drove the choice?`,
      depth: candidateTurns,
    };
  }
  return {
    content: `What was the most fragile part of that approach, and what did you change after you saw it under real conditions?`,
    depth: candidateTurns,
  };
}

function acknowledgement(level: number, skipped: boolean): string {
  if (skipped) return "No problem — skipping is allowed. It tells us where to focus, not whether you belong.";
  if (level >= 4) return "That's a clear example — you named the decision, the constraint, and the outcome.";
  if (level === 3) return "Good — that gives me a concrete picture.";
  return "Thanks for walking me through that. Let's make it more concrete.";
}

function wrapUp(): string {
  return "That's the last question. You stayed with some genuinely useful evidence, and you were honest where it was thin — both help. I'm putting your readiness report together now.";
}

async function persistTurn(
  store: ClaimReadyStore,
  input: Omit<NewTurn, "turnNumber"> & { turnNumber?: number },
  turns: Turn[],
): Promise<Turn> {
  return store.insertTurn({
    ...input,
    turnNumber: turns.length + 1,
  });
}

export async function advanceInterview(input: {
  assessment: Assessment;
  topics: AssessmentTopic[];
  diagnostic: DiagnosticResponse[];
  claims: Claim[];
  turns: Turn[];
  answer: { content: string; inputMode: InputMode; skip: boolean } | null;
  store: ClaimReadyStore;
}): Promise<AdvanceResult> {
  const { assessment, topics, diagnostic, claims, store } = input;
  let turns = [...input.turns];
  const plan = buildInterviewPlan(assessment, topics, diagnostic, claims);
  const catalogMap = topicMapFor(assessment.role);

  const lastTurn = turns.at(-1) ?? null;
  const awaiting = lastTurn?.speaker === "coach";

  // Persist the candidate answer if the coach is waiting for one.
  if (awaiting && input.answer) {
    const topicId = lastTurn?.topicId ?? null;
    const content = input.answer.skip
      ? "Not sure / skip topic."
      : input.answer.content.trim().slice(0, 4000);
    if (content.length === 0) {
      throw new Error("Answer cannot be empty.");
    }
    const candidateTurn = await persistTurn(
      store,
      {
        assessmentId: assessment.id,
        topicId,
        speaker: "candidate",
        content,
        probeDepth: lastTurn?.probeDepth ?? 0,
        inputMode: input.answer.skip ? "skip" : input.answer.inputMode,
        coachNote: null,
      },
      turns,
    );
    turns = [...turns, candidateTurn];
  }

  const lastCoach = [...turns].reverse().find((turn) => turn.speaker === "coach") ?? null;
  const candidateTurns = turns.filter((turn) => turn.speaker === "candidate");
  const coachTurns = turns.filter((turn) => turn.speaker === "coach");
  const activeTopicId = lastCoach?.topicId ?? null;

  // Opening turn.
  if (turns.length === 0) {
    const firstTopicId = plan.topicIds[0];
    const topic = firstTopicId ? catalogMap.get(firstTopicId) : undefined;
    if (!firstTopicId || !topic) {
      const doneSnapshot = buildSnapshot(assessment, plan, [], topics);
      return { coachTurn: null, snapshot: doneSnapshot, done: true };
    }
    const diag = diagnosticLevels(assessment.role, diagnostic).get(firstTopicId);
    const anchor = findAnchor(claims, assessment.role, firstTopicId);
    const content = openingFor(assessment, topic, anchor, diag === 1, 0);
    const coachTurn = await persistTurn(
      store,
      {
        assessmentId: assessment.id,
        topicId: firstTopicId,
        speaker: "coach",
        content: sanitizeCoachText(content),
        probeDepth: 0,
        inputMode: "text",
        coachNote: `${topic.coachWhy}${anchor ? ` Linked claim: “${anchor.label}”.` : ""}`,
      },
      turns,
    );
    turns = [...turns, coachTurn];
    return { coachTurn, snapshot: buildSnapshot(assessment, plan, turns, topics), done: false };
  }

  // If the last turn is already a coach turn and no answer was supplied, return state.
  if (awaiting && !input.answer) {
    return { coachTurn: null, snapshot: buildSnapshot(assessment, plan, turns, topics), done: false };
  }

  const topicId = activeTopicId;
  if (!topicId) {
    const doneSnapshot = buildSnapshot(assessment, plan, turns, topics);
    return { coachTurn: null, snapshot: doneSnapshot, done: true };
  }

  const topic = catalogMap.get(topicId);
  if (!topic) {
    const doneSnapshot = buildSnapshot(assessment, plan, turns, topics);
    return { coachTurn: null, snapshot: doneSnapshot, done: true };
  }

  const state = topicState(topicId, turns, diagnostic, assessment.role);
  const skipped = turns.some(
    (turn) => turn.speaker === "candidate" && turn.topicId === topicId && turn.inputMode === "skip",
  );
  const diagMissed = diagnosticLevels(assessment.role, diagnostic).get(topicId) === 1;
  const planIndex = plan.topicIds.indexOf(topicId);
  const variantIndex = Math.max(0, planIndex) + (assessment.kind === "reassessment" ? 1 : 0);

  const atTurnCap =
    candidateTurns.length >= plan.maxCandidateTurns || coachTurns.length >= plan.maxCoachTurns;

  // Continue probing this topic.
  if (!state.done && !atTurnCap) {
    const probe = probeFor(topic, assessment, state.bestLevel, state.candidateTurns, diagMissed, variantIndex);
    const content = `${acknowledgement(state.bestLevel, skipped)}\n\n${probe.content}`;
    const coachTurn = await persistTurn(
      store,
      {
        assessmentId: assessment.id,
        topicId,
        speaker: "coach",
        content: sanitizeCoachText(content),
        probeDepth: probe.depth,
        inputMode: "text",
        coachNote: `Probing ${topic.label} one level deeper. ${topic.coachWhy}`,
      },
      turns,
    );
    turns = [...turns, coachTurn];
    return { coachTurn, snapshot: buildSnapshot(assessment, plan, turns, topics), done: false };
  }

  // Move to the next pending topic, or wrap up.
  const nextTopicId = plan.topicIds.find((id) => {
    if (id === topicId) return false;
    return !topicState(id, turns, diagnostic, assessment.role).done;
  });

  if (!nextTopicId || atTurnCap) {
    const coachTurn = await persistTurn(
      store,
      {
        assessmentId: assessment.id,
        topicId: null,
        speaker: "coach",
        content: wrapUp(),
        probeDepth: 0,
        inputMode: "text",
        coachNote: "Adaptive interview complete. Scores are computed separately from the transcript.",
      },
      turns,
    );
    turns = [...turns, coachTurn];
    return { coachTurn, snapshot: buildSnapshot(assessment, plan, turns, topics), done: true };
  }

  const nextTopic = catalogMap.get(nextTopicId);
  if (!nextTopic) {
    return { coachTurn: null, snapshot: buildSnapshot(assessment, plan, turns, topics), done: true };
  }

  const nextAnchor = findAnchor(claims, assessment.role, nextTopicId);
  const nextDiag = diagnosticLevels(assessment.role, diagnostic).get(nextTopicId);
  const nextVariant = Math.max(0, plan.topicIds.indexOf(nextTopicId)) + (assessment.kind === "reassessment" ? 1 : 0);
  const opening = openingFor(assessment, nextTopic, nextAnchor, nextDiag === 1, nextVariant);
  const content = `${acknowledgement(state.bestLevel, skipped)}\n\n${opening}`;

  const coachTurn = await persistTurn(
    store,
    {
      assessmentId: assessment.id,
      topicId: nextTopicId,
      speaker: "coach",
      content: sanitizeCoachText(content),
      probeDepth: 0,
      inputMode: "text",
      coachNote: `${nextTopic.coachWhy}${nextAnchor ? ` Linked claim: “${nextAnchor.label}”.` : ""}`,
    },
    turns,
  );
  turns = [...turns, coachTurn];

  return { coachTurn, snapshot: buildSnapshot(assessment, plan, turns, topics), done: false };
}

export function buildSnapshot(
  assessment: Assessment,
  plan: InterviewPlan,
  turns: Turn[],
  topics: AssessmentTopic[],
): InterviewSnapshot {
  const labels = new Map(topics.map((topic) => [topic.topicId, topic.label]));
  const states = plan.topicIds.map((topicId) => ({
    topicId,
    label: labels.get(topicId) ?? topicFor(assessment.role, topicId)?.label ?? topicId,
    state: topicState(topicId, turns, [], assessment.role),
  }));

  const lastTurn = turns.at(-1) ?? null;
  const awaiting = lastTurn?.speaker === "coach" && lastTurn.topicId !== null;
  const lastTopicId = lastTurn?.speaker === "coach" ? lastTurn.topicId : null;
  const lastTopicDone = lastTopicId
    ? states.find((entry) => entry.topicId === lastTopicId)?.state.done ?? false
    : false;

  let activeTopicId: string | null = null;
  if (awaiting && lastTopicId && !lastTopicDone) {
    activeTopicId = lastTopicId;
  } else {
    activeTopicId = states.find((entry) => !entry.state.done)?.topicId ?? null;
  }

  const allDone = states.every((entry) => entry.state.done);
  const done = allDone || (lastTurn?.speaker === "coach" && lastTurn.topicId === null);

  const candidateTurns = turns.filter((turn) => turn.speaker === "candidate");
  const currentTopic = activeTopicId ? topicFor(assessment.role, activeTopicId) : null;
  const currentProbe = lastTurn && lastTurn.topicId === activeTopicId ? lastTurn.probeDepth : 0;

  return {
    currentTopicId: activeTopicId,
    currentTopicLabel: currentTopic?.label ?? null,
    awaitingAnswer: awaiting && !done,
    probeDepth: currentProbe,
    turnsUsed: candidateTurns.length,
    maxTurns: plan.maxCandidateTurns,
    done,
    topics: states.map((entry) => ({
      topicId: entry.topicId,
      label: entry.label,
      status: entry.state.done ? "done" : entry.topicId === activeTopicId ? "active" : "pending",
    })),
  };
}
