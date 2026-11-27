import { requireSession } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { getStore } from "@/lib/db";
import { newId } from "@/lib/db/store";
import type { NewClaim } from "@/lib/db/store";
import { assertSameOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";
import type { Claim, ClaimKind } from "@/lib/types";

export const runtime = "nodejs";

const KINDS: ClaimKind[] = ["skill", "tool", "role", "project", "soft"];

function cleanLabel(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "Claim label is required.");
  const label = value.trim().slice(0, 90);
  if (label.length < 2) throw new HttpError(400, "Claim label is too short.");
  return label;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const { id } = await context.params;
    if (session.id !== id) throw new HttpError(403, "That session does not belong to you.");

    const body = await readJson(request);
    const updates = Array.isArray(body.updates) ? body.updates : [];
    const added = Array.isArray(body.added) ? body.added : [];

    const store = getStore();
    const existing = await store.listClaims(session.id);
    const byId = new Map(existing.map((claim) => [claim.id, claim]));

    let edited = 0;
    for (const raw of updates) {
      if (!raw || typeof raw !== "object") continue;
      const update = raw as Record<string, unknown>;
      if (typeof update.id !== "string" || !byId.has(update.id)) continue;
      const patch: Partial<Pick<Claim, "label" | "detail" | "kind" | "status">> = {};
      if (typeof update.label === "string") patch.label = update.label.trim().slice(0, 90);
      if (typeof update.detail === "string") patch.detail = update.detail.trim().slice(0, 400);
      if (typeof update.kind === "string" && (KINDS as string[]).includes(update.kind)) patch.kind = update.kind as ClaimKind;
      if (update.active === false) patch.status = "removed";
      if (update.active === true) patch.status = "active";
      if (Object.keys(patch).length === 0) continue;
      await store.updateClaim(update.id, patch);
      edited += 1;
    }

    const toInsert: NewClaim[] = [];
    for (const raw of added.slice(0, 12)) {
      if (!raw || typeof raw !== "object") continue;
      const entry = raw as Record<string, unknown>;
      const label = cleanLabel(entry.label);
      const kind = typeof entry.kind === "string" && (KINDS as string[]).includes(entry.kind)
        ? (entry.kind as ClaimKind)
        : "skill";
      toInsert.push({
        id: newId(),
        sessionId: session.id,
        kind,
        label,
        detail: typeof entry.detail === "string" && entry.detail.trim() ? entry.detail.trim().slice(0, 400) : "Added by you — not on the resume.",
        sourceSnippet: "Added by candidate (not on resume).",
        confidence: "explicit",
        origin: "candidate",
        status: "active",
        sortOrder: existing.length + toInsert.length,
      });
    }
    if (toInsert.length > 0) await store.insertClaims(toInsert);

    await logSessionEvent(session, "claims_confirmed", {
      claims_edited_count: edited,
      unstated_skills_added_count: toInsert.length,
    });

    const claims = (await store.listClaims(session.id)).filter((claim) => claim.status === "active");
    return json({ claims });
  } catch (error) {
    return errorResponse(error);
  }
}
