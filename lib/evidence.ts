import type { Turn } from "@/lib/types";

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Returns a verbatim substring of a candidate turn, or null. */
export function verifyVerbatim(quote: string, turns: Turn[]): { turnId: string; quote: string } | null {
  const cleaned = quote.trim().replace(/^["'“”]+|["'“”]+$/g, "").trim();
  if (cleaned.length < 4) return null;

  const candidateTurns = turns.filter((turn) => turn.speaker === "candidate" && turn.content.trim().length > 0);

  for (const turn of candidateTurns) {
    if (turn.content.includes(cleaned)) {
      return { turnId: turn.id, quote: cleaned };
    }
  }

  // Whitespace-tolerant match: build a regex from the quote's tokens so the
  // returned segment is still an exact substring of the original turn.
  const tokens = cleaned.split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (tokens.length === 0) return null;
  const pattern = new RegExp(tokens.join("\\s+"), "i");
  for (const turn of candidateTurns) {
    const match = pattern.exec(turn.content);
    if (match) return { turnId: turn.id, quote: match[0] };
  }

  return null;
}

/** A short, exact substring of a turn suitable for an evidence drawer. */
export function quoteFromTurn(turn: Turn, max = 240): string {
  const content = turn.content.trim();
  if (content.length <= max) return content;
  const slice = content.slice(0, max);
  const lastBoundary = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("? "), slice.lastIndexOf("! "));
  if (lastBoundary >= 80) return slice.slice(0, lastBoundary + 1).trim();
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > 80 ? slice.slice(0, lastSpace) : slice).trim();
}

export function firstSentence(value: string, max = 220): string {
  const text = value.trim();
  const match = text.match(/^(.{40,}?[.!?])(?:\s|$)/);
  if (match && match[1].length <= max) return match[1].trim();
  return text.slice(0, max).trim();
}
