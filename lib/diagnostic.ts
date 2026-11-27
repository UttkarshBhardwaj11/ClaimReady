import { topicsFor, topicMapFor } from "@/lib/catalog";
import { DIAGNOSTIC_ITEMS } from "@/lib/diagnostic-items";
import { claimTopicIds } from "@/lib/resume/claims";
import type { Claim, DiagnosticItem, DiagnosticResponse, RoleId } from "@/lib/types";

export function selectDiagnosticItems(
  role: RoleId,
  claims: Claim[],
  options: { focusTopicIds?: string[]; excludeItemIds?: string[]; limit?: number } = {},
): DiagnosticItem[] {
  const limit = options.limit ?? 12;
  const focus = new Set(options.focusTopicIds ?? []);
  const excluded = new Set(options.excludeItemIds ?? []);
  const topics = topicsFor(role);
  const weightMap = new Map(topics.map((topic) => [topic.id, topic.weight]));

  const claimedTopics = new Set<string>();
  for (const claim of claims) {
    for (const topicId of claimTopicIds(claim.label, claim.detail, role)) claimedTopics.add(topicId);
  }

  const pool = DIAGNOSTIC_ITEMS[role].filter((item) => (focus.size > 0 ? focus.has(item.topicId) : true));

  const scored = pool.map((item) => {
    let score = (weightMap.get(item.topicId) ?? 0.05) * 10;
    if (claimedTopics.has(item.topicId)) score += 1.5;
    if (focus.has(item.topicId)) score += 5;
    if (excluded.has(item.id)) score -= 2.5;
    score += item.level === 2 ? 0.15 : 0;
    return { item, score };
  });

  // First pass: one item per topic, highest score first, so the diagnostic is broad.
  const chosen: DiagnosticItem[] = [];
  const usedTopics = new Set<string>();
  for (const entry of [...scored].sort((a, b) => b.score - a.score)) {
    if (chosen.length >= limit) break;
    if (usedTopics.has(entry.item.topicId)) continue;
    chosen.push(entry.item);
    usedTopics.add(entry.item.topicId);
  }

  // Second pass: fill remaining slots with the best unused items.
  for (const entry of [...scored].sort((a, b) => b.score - a.score)) {
    if (chosen.length >= limit) break;
    if (chosen.some((item) => item.id === entry.item.id)) continue;
    chosen.push(entry.item);
  }

  return chosen.sort((a, b) => {
    const weightA = weightMap.get(a.topicId) ?? 0;
    const weightB = weightMap.get(b.topicId) ?? 0;
    return weightB - weightA || a.id.localeCompare(b.id);
  });
}

export function scoreDiagnostic(
  assessmentId: string,
  items: DiagnosticItem[],
  answers: Record<string, number>,
): Array<Omit<DiagnosticResponse, "id" | "createdAt">> {
  return items.map((item) => {
    const selected = answers[item.id];
    const selectedIndex = Number.isInteger(selected) ? selected : -1;
    return {
      assessmentId,
      itemId: item.id,
      topicId: item.topicId,
      selectedIndex,
      isCorrect: selectedIndex === item.correctIndex,
    };
  });
}

export function diagnosticLevels(role: RoleId, responses: DiagnosticResponse[]): Map<string, number> {
  const map = new Map<string, number>();
  const topicIds = new Set(topicsFor(role).map((topic) => topic.id));
  for (const response of responses) {
    if (!topicIds.has(response.topicId)) continue;
    const current = map.get(response.topicId) ?? 1;
    if (response.isCorrect) map.set(response.topicId, 2);
    else if (!map.has(response.topicId)) map.set(response.topicId, 1);
    else map.set(response.topicId, current);
  }
  return map;
}

export function diagnosticSummary(
  role: RoleId,
  items: DiagnosticItem[],
  answers: Record<string, number>,
): { correct: number; total: number; byTopic: Record<string, { correct: number; total: number }> } {
  const byTopic: Record<string, { correct: number; total: number }> = {};
  let correct = 0;
  for (const item of items) {
    const isCorrect = answers[item.id] === item.correctIndex;
    if (isCorrect) correct += 1;
    byTopic[item.topicId] = byTopic[item.topicId] ?? { correct: 0, total: 0 };
    byTopic[item.topicId].total += 1;
    if (isCorrect) byTopic[item.topicId].correct += 1;
  }
  return { correct, total: items.length, byTopic };
}

export function topicLabel(role: RoleId, topicId: string): string {
  return topicMapFor(role).get(topicId)?.label ?? topicId;
}
