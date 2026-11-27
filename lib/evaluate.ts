import { z } from "zod";
import { aiMode, geminiJson } from "@/lib/ai/gemini";
import { ROLE_META, topicFor } from "@/lib/catalog";
import { diagnosticLevels } from "@/lib/diagnostic";
import { firstSentence, quoteFromTurn, verifyVerbatim } from "@/lib/evidence";
import type {
  AssessmentTopic,
  Claim,
  DiagnosticResponse,
  RoleId,
  Seniority,
  Turn,
} from "@/lib/types";

export const LEVEL_LABELS = ["", "Recognition", "Concept", "Application", "Reasoning", "Depth"] as const;

export const LEVEL_DESCRIPTIONS: Record<number, string> = {
  1: "Recognises the term or definition but cannot yet explain or apply it.",
  2: "Explains the mechanism in theory but struggles with concrete constraints or edge cases.",
  3: "Applies it to a real scenario or project with clear inputs and outputs.",
  4: "Weighs trade-offs, justifies decisions with constraints, and diagnoses failures.",
  5: "Shows second-order effects, edge cases, cross-system implications, and lessons from ownership.",
};

export const SOFT_LABELS: Record<SoftDimension, string> = {
  structured: "Structured Communication",
  ownership: "Ownership & Accountability",
  tradeoff: "Trade-off & Ambiguity Navigation",
  empathy: "Stakeholder Empathy",
};

export type SoftDimension = "structured" | "ownership" | "tradeoff" | "empathy";

export type TopicEvaluation = {
  topicId: string;
  level: number;
  evidenceTurnId: string | null;
  evidenceQuote: string;
  rubricNote: string;
};

export type SoftEvaluation = {
  dimension: SoftDimension;
  level: number;
  evidenceTurnId: string | null;
  evidenceQuote: string;
  rubricNote: string;
};

export type Evaluation = {
  topics: TopicEvaluation[];
  soft: SoftEvaluation[];
  summary: string;
  engine: "gemini" | "deterministic";
};

export type AnswerSignals = {
  words: number;
  topicHits: number;
  hasNumber: boolean;
  tradeoff: boolean;
  depth: boolean;
  ownership: boolean;
  empathy: boolean;
  structure: boolean;
  vague: boolean;
  mistake: boolean;
};

const TRADEOFF_RE = /trade-?off|because|decided|chose|constraint|cost|latency|risk|alternative|instead|prioriti[sz]ed|downside|upside|rejected|weighed/i;
const DEPTH_RE = /edge case|edge-case|failure|failed|broke|bottleneck|lesson|unexpected|incident|rollback|second-order|at scale|regret|surprised|mitigat|post-?mortem|what i changed/i;
const EMPATHY_RE = /user|customer|team|downstream|stakeholder|impact|support|on-call|business partner|sales/i;
const STRUCTURE_RE = /first|second|third|then|finally|because|so that|two options|to summarize|the trade-?off|on one hand|the other hand/i;
const VAGUE_RE = /^(we|they)\s+(did|handled|worked on|used)\s+(stuff|things|it)|various things|several things|stuff like that/i;
const MISTAKE_RE = /i (missed|should have|got wrong|underestimated|learned)|my mistake|i would do (it )?differently/i;

export function analyzeAnswer(text: string, keywords: string[]): AnswerSignals {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const lower = text.toLowerCase();
  const topicHits = keywords.filter((keyword) => lower.includes(keyword.toLowerCase())).length;
  const iCount = (text.match(/\bI\b/g) ?? []).length;
  const weCount = (text.match(/\bwe\b/gi) ?? []).length;
  return {
    words,
    topicHits,
    hasNumber: /\d/.test(text),
    tradeoff: TRADEOFF_RE.test(text),
    depth: DEPTH_RE.test(text),
    ownership: iCount > 0 && iCount >= Math.max(1, weCount * 0.5),
    empathy: EMPATHY_RE.test(text),
    structure: STRUCTURE_RE.test(text),
    vague: VAGUE_RE.test(text),
    mistake: MISTAKE_RE.test(text),
  };
}

export function scoreAnswer(
  text: string,
  topicKeywords: string[],
  priorLevel: number,
): { level: number; signals: AnswerSignals } {
  const signals = analyzeAnswer(text, topicKeywords);
  let level = 1;

  if (signals.words >= 10 && (signals.topicHits > 0 || signals.structure)) level = 2;
  if (signals.words >= 25 && signals.topicHits > 0 && (signals.hasNumber || signals.ownership || signals.structure)) level = 3;
  if (signals.words >= 40 && signals.topicHits > 0 && signals.tradeoff) level = 4;
  if (signals.words >= 60 && signals.topicHits > 0 && signals.tradeoff && signals.depth) level = 5;

  if (signals.vague && signals.words < 25) level = Math.min(level, 2);
  if (signals.topicHits === 0 && signals.words < 40) level = Math.min(level, 2);

  // One answer can move at most two levels; this keeps a single polished story
  // from jumping straight to "mastery".
  level = Math.min(level, priorLevel + 2);
  return { level: Math.max(1, Math.min(5, level)), signals };
}

export function levelUpGuidance(topicLabel: string, level: number): string {
  if (level <= 1) return `For ${topicLabel}, explain the mechanism in your own words, then attach one concrete example.`;
  if (level === 2) return `For ${topicLabel}, apply it to a specific project: inputs, the decision you made, and the outcome.`;
  if (level === 3) return `For ${topicLabel}, make the trade-offs explicit: constraints, alternatives, and why you chose this one.`;
  if (level === 4) return `For ${topicLabel}, go one layer deeper: edge cases, failure modes, and what you changed after real feedback.`;
  return `For ${topicLabel}, keep articulating second-order effects and what you would change at scale.`;
}

export function sanitizeCoachText(value: string): string {
  return value
    .replace(/\bfailed\b/gi, "did not land yet")
    .replace(/\bfailure\b/gi, "setback")
    .replace(/\bwrong\b/gi, "not yet the strongest example")
    .replace(/\binsufficient\b/gi, "not yet enough")
    .replace(/\binadequate\b/gi, "still developing")
    .replace(/\bpoor\b/gi, "emerging")
    .replace(/\bshallow\b/gi, "high-level")
    .replace(/\bweak\b/gi, "early-stage")
    .replace(/\bunacceptable\b/gi, "not aligned with the target yet")
    .replace(/\bfailed\b/gi, "did not land yet");
}

type DeterministicInput = {
  role: RoleId;
  topics: AssessmentTopic[];
  diagnostic: DiagnosticResponse[];
  turns: Turn[];
};

export function deterministicTopicEvaluations(input: DeterministicInput): TopicEvaluation[] {
  const { role, topics, diagnostic, turns } = input;
  const diagLevels = diagnosticLevels(role, diagnostic);
  const candidateTurns = turns.filter((turn) => turn.speaker === "candidate" && turn.inputMode !== "skip");

  const results: TopicEvaluation[] = [];

  for (const topicRow of topics) {
    const catalogTopic = topicFor(role, topicRow.topicId);
    if (!catalogTopic) continue;

    const topicTurns = candidateTurns.filter((turn) => turn.topicId === topicRow.topicId);
    const diagLevel = diagLevels.get(topicRow.topicId);
    if (diagLevel === undefined && topicTurns.length === 0) continue;

    let prior = diagLevel ?? 1;
    let best: { turn: Turn; level: number } | null = null;
    for (const turn of topicTurns) {
      const scored = scoreAnswer(turn.content, catalogTopic.keywords, prior);
      prior = Math.max(prior, scored.level);
      if (!best || scored.level > best.level || (scored.level === best.level && turn.content.length > best.turn.content.length)) {
        best = { turn, level: scored.level };
      }
    }

    const level = Math.max(diagLevel ?? 0, best?.level ?? 0, 1);
    let evidenceTurnId: string | null = null;
    let evidenceQuote = "";
    if (best) {
      evidenceTurnId = best.turn.id;
      evidenceQuote = quoteFromTurn(best.turn);
    } else {
      const response = diagnostic.find((entry) => entry.topicId === topicRow.topicId);
      evidenceQuote = response
        ? `Objective check: item ${response.itemId} ${response.isCorrect ? "answered correctly" : "missed"}.`
        : "No direct evidence captured.";
    }

    results.push({
      topicId: topicRow.topicId,
      level,
      evidenceTurnId,
      evidenceQuote,
      rubricNote: `You showed ${LEVEL_LABELS[Math.round(level)] ?? "early"} evidence. ${levelUpGuidance(catalogTopic.label, level)}`,
    });
  }

  return results;
}

export function deterministicSoftEvaluations(turns: Turn[]): SoftEvaluation[] {
  const candidateTurns = turns.filter(
    (turn) => turn.speaker === "candidate" && turn.inputMode !== "skip" && turn.content.trim().split(/\s+/).length >= 8,
  );
  if (candidateTurns.length === 0) return [];

  const allText = candidateTurns.map((turn) => turn.content).join("\n");
  const signals = candidateTurns.map((turn) => ({ turn, signals: analyzeAnswer(turn.content, []) }));
  const avgWords = signals.reduce((sum, entry) => sum + entry.signals.words, 0) / signals.length;

  const pickTurn = (predicate: (entry: (typeof signals)[number]) => boolean): Turn => {
    const matching = signals.filter(predicate);
    if (matching.length > 0) {
      return matching.sort((a, b) => b.turn.content.length - a.turn.content.length)[0].turn;
    }
    return [...candidateTurns].sort((a, b) => b.content.length - a.content.length)[0];
  };

  const iCount = (allText.match(/\bI\b/g) ?? []).length;
  const weCount = (allText.match(/\bwe\b/gi) ?? []).length;
  const ownershipRatio = iCount / Math.max(1, iCount + weCount);
  const mistake = MISTAKE_RE.test(allText);

  let ownershipLevel = 1;
  if (iCount >= 1) ownershipLevel = 3;
  if (weCount > 0 && iCount === 0) ownershipLevel = 2;
  if (iCount >= 3 && ownershipRatio >= 0.5) ownershipLevel = 4;
  if (mistake) ownershipLevel = Math.min(4, ownershipLevel + 1);

  const structureCount = signals.filter((entry) => entry.signals.structure).length;
  let structuredLevel = 1;
  if (structureCount >= 1) structuredLevel = 2;
  if (structureCount >= 2 && avgWords >= 20) structuredLevel = 3;
  if (structureCount >= 3 && avgWords >= 25 && avgWords <= 180) structuredLevel = 4;

  const tradeoffCount = signals.filter((entry) => entry.signals.tradeoff).length;
  const tradeoffLevel = tradeoffCount === 0 ? 1 : tradeoffCount === 1 ? 2 : tradeoffCount === 2 ? 3 : 4;

  const empathyCount = signals.filter((entry) => entry.signals.empathy).length;
  const empathyLevel = empathyCount === 0 ? 1 : empathyCount === 1 ? 2 : empathyCount === 2 ? 3 : 4;

  const build = (dimension: SoftDimension, level: number, predicate: (entry: (typeof signals)[number]) => boolean, note: string): SoftEvaluation => {
    const turn = pickTurn(predicate);
    return {
      dimension,
      level,
      evidenceTurnId: turn.id,
      evidenceQuote: quoteFromTurn(turn),
      rubricNote: note,
    };
  };

  return [
    build("structured", structuredLevel, (entry) => entry.signals.structure, `Observed ${structureCount} answer(s) with an explicit structure and an average of ${Math.round(avgWords)} words. Lead with the thesis, then two or three grouped points.`),
    build("ownership", ownershipLevel, (entry) => entry.signals.ownership, `You used "I" ${iCount} time(s) and "we" ${weCount} time(s). Keep personal contribution distinct from team outcome, and name one thing you would do differently.`),
    build("tradeoff", tradeoffLevel, (entry) => entry.signals.tradeoff, `${tradeoffCount} answer(s) named an explicit trade-off or constraint. Before solving, clarify the constraint and state the alternative you rejected.`),
    build("empathy", empathyLevel, (entry) => entry.signals.empathy, `${empathyCount} answer(s) considered users, the team, or downstream impact. Name who is affected and what they would notice.`),
  ];
}

function buildDeterministicSummary(role: RoleId, topics: TopicEvaluation[], topicsMeta: AssessmentTopic[]): string {
  const meta = new Map(topicsMeta.map((topic) => [topic.topicId, topic]));
  const ranked = [...topics].sort((a, b) => (meta.get(b.topicId)?.weight ?? 0) - (meta.get(a.topicId)?.weight ?? 0));
  const strongest = [...topics].sort((a, b) => b.level - a.level || (meta.get(b.topicId)?.weight ?? 0) - (meta.get(a.topicId)?.weight ?? 0))[0];
  const gap = ranked.find((topic) => topic.level < (meta.get(topic.topicId)?.targetLevel ?? 3)) ?? ranked[0];

  if (strongest && strongest.level >= 3) {
    return `You showed real evidence in ${meta.get(strongest.topicId)?.label ?? strongest.topicId}. The highest-leverage next step is ${meta.get(gap.topicId)?.label ?? gap.topicId}, which carries a lot of weight for ${ROLE_META[role].label} interviews.`;
  }
  return `You gave honest signals about where your evidence is still forming. That is useful: the plan below targets the highest-weight gaps for ${ROLE_META[role].label} first.`;
}

const evalSchema = z.object({
  topics: z
    .array(
      z.object({
        topicId: z.string(),
        level: z.number().min(1).max(5),
        evidenceQuote: z.string().min(4).max(400),
        rubricNote: z.string().max(320),
      }),
    )
    .max(12),
  softSkills: z
    .array(
      z.object({
        dimension: z.enum(["structured", "ownership", "tradeoff", "empathy"]),
        level: z.number().min(1).max(4),
        evidenceQuote: z.string().min(4).max(400),
        rubricNote: z.string().max(320),
      }),
    )
    .max(4),
  summary: z.string().max(600),
});

const EVALUATOR_SYSTEM = `You are a calibrated, evidence-only interview evaluator for ClaimReady.
You score a transcript against a 5-level competence scale and a 4-dimension soft-skill rubric.
Hard rules:
- Score only what the candidate actually demonstrated. Never infer from tone, accent, or confidence.
- evidenceQuote MUST be copied verbatim from a CANDIDATE turn. No paraphrase, no ellipsis, no quotes from the coach.
- Do not invent metrics, projects, or experience.
- Coach tone: supportive, specific, never judgmental. Do not use the words wrong, failed, failure, insufficient, poor, weak, shallow, or unacceptable.
- If a topic has no candidate evidence, omit it rather than guessing.
- Levels: 1 Recognition, 2 Concept, 3 Application, 4 Reasoning, 5 Depth.
- Soft dimensions: structured, ownership, tradeoff, empathy, each 1-4.
Return only JSON matching the requested shape.`;

function transcriptForPrompt(turns: Turn[]): string {
  return turns
    .filter((turn) => turn.speaker !== "system")
    .map((turn) => `${turn.speaker === "coach" ? "COACH" : "CANDIDATE"} [${turn.topicId ?? "general"}]: ${turn.content}`)
    .join("\n");
}

export async function evaluateAssessment(input: {
  role: RoleId;
  seniority: Seniority;
  topics: AssessmentTopic[];
  diagnostic: DiagnosticResponse[];
  turns: Turn[];
  claims: Claim[];
}): Promise<Evaluation> {
  const { role, seniority, topics, diagnostic, turns } = input;
  const deterministicTopics = deterministicTopicEvaluations({ role, topics, diagnostic, turns });
  const deterministicSoft = deterministicSoftEvaluations(turns);
  const fallback: Evaluation = {
    topics: deterministicTopics,
    soft: deterministicSoft,
    summary: buildDeterministicSummary(role, deterministicTopics, topics),
    engine: "deterministic",
  };

  if (aiMode() !== "gemini" || turns.length < 2) return fallback;

  const diag = diagnosticLevels(role, diagnostic);
  const topicLines = topics
    .map((topic) => {
      const level = diag.get(topic.topicId);
      return `- ${topic.topicId} (${topic.label}) weight=${topic.weight} target=${topic.targetLevel} diagnostic=${level ? `Level ${level}` : "not tested"}`;
    })
    .join("\n");

  const prompt = `Role: ${ROLE_META[role].label}
Seniority band: ${seniority === "fresher" ? "Fresher" : "Career Pivoter"}
Assessment topics:
${topicLines}

Transcript:
${transcriptForPrompt(turns)}

Return JSON:
{
  "topics": [{ "topicId": "...", "level": 1-5, "evidenceQuote": "verbatim candidate words", "rubricNote": "what was shown + what Level+1 requires" }],
  "softSkills": [{ "dimension": "structured|ownership|tradeoff|empathy", "level": 1-4, "evidenceQuote": "verbatim candidate words", "rubricNote": "observable marker, not personality" }],
  "summary": "one supportive sentence naming one strength and the highest-leverage gap"
}`;

  const result = await geminiJson(
    { system: EVALUATOR_SYSTEM, prompt, temperature: 0, maxOutputTokens: 2400, timeoutMs: 20_000 },
    evalSchema,
  );

  if (!result) return fallback;

  const mergedTopics = deterministicTopics.map((topic) => {
    const candidate = result.topics.find((entry) => entry.topicId === topic.topicId);
    if (!candidate) return topic;
    const verified = verifyVerbatim(candidate.evidenceQuote, turns);
    if (!verified) return topic;
    return {
      topicId: topic.topicId,
      level: Math.max(1, Math.min(5, Math.round(candidate.level))),
      evidenceTurnId: verified.turnId,
      evidenceQuote: verified.quote,
      rubricNote: sanitizeCoachText(candidate.rubricNote),
    };
  });

  const softMap = new Map(deterministicSoft.map((entry) => [entry.dimension, entry]));
  for (const candidate of result.softSkills) {
    const verified = verifyVerbatim(candidate.evidenceQuote, turns);
    if (!verified) continue;
    softMap.set(candidate.dimension, {
      dimension: candidate.dimension,
      level: Math.max(1, Math.min(4, Math.round(candidate.level))),
      evidenceTurnId: verified.turnId,
      evidenceQuote: verified.quote,
      rubricNote: sanitizeCoachText(candidate.rubricNote),
    });
  }

  const soft = (Object.keys(SOFT_LABELS) as SoftDimension[])
    .map((dimension) => softMap.get(dimension))
    .filter((entry): entry is SoftEvaluation => Boolean(entry));

  return {
    topics: mergedTopics,
    soft,
    summary: sanitizeCoachText(result.summary) || fallback.summary,
    engine: "gemini",
  };
}

export function evidencePreview(turn: Turn | null): string {
  if (!turn) return "";
  return firstSentence(turn.content);
}
