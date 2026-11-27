import { requireSession } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { getRunnerState } from "@/lib/assessment";
import { getStore } from "@/lib/db";
import { advanceInterview } from "@/lib/interview";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/http";
import type { InputMode } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

function chunkText(value: string, size = 26): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < value.length; index += size) chunks.push(value.slice(index, index + size));
  return chunks;
}

function sseResponse(coachText: string, payload: Record<string, unknown>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`event: meta\ndata: ${JSON.stringify(payload)}\n\n`));
      for (const chunk of chunkText(coachText)) {
        controller.enqueue(encoder.encode(`event: delta\ndata: ${JSON.stringify({ text: chunk })}\n\n`));
      }
      controller.enqueue(
        encoder.encode(`event: done\ndata: ${JSON.stringify(payload)}\n\n`),
      );
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const { id } = await context.params;
    const store = getStore();
    const assessment = await store.getAssessment(id);
    if (!assessment) throw new HttpError(404, "Assessment not found.");
    if (assessment.sessionId !== session.id) throw new HttpError(403, "That assessment does not belong to you.");
    if (assessment.status === "diagnostic") throw new HttpError(409, "Finish the objective check first.");

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const skip = body.skip === true;
    const inputMode: InputMode = body.inputMode === "stt" ? "stt" : "text";
    const content = typeof body.content === "string" ? body.content.slice(0, 4000) : "";

    if (assessment.status === "complete") {
      return sseResponse("", { done: true, snapshot: null, reportUrl: `/report/${assessment.id}` });
    }

    const turns = await store.listTurns(id);
    const topics = await store.listAssessmentTopics(id);
    const diagnostic = await store.listDiagnosticResponses(id);
    const claims = (await store.listClaims(session.id)).filter((claim) => claim.status === "active");

    const awaiting = turns.at(-1)?.speaker === "coach";
    if (awaiting && !skip && content.trim().length < 2) {
      throw new HttpError(400, "Write a short answer, or use “Not sure / skip topic”.");
    }

    const previousCoach = [...turns].reverse().find((turn) => turn.speaker === "coach") ?? null;

    const result = await advanceInterview({
      assessment,
      topics,
      diagnostic,
      claims,
      turns,
      answer: awaiting ? { content, inputMode, skip } : null,
      store,
    });

    if (awaiting) {
      await logSessionEvent(session, "interview_turn_submitted", {
        topic_id: previousCoach?.topicId ?? null,
        turn_number: turns.filter((turn) => turn.speaker === "candidate").length + 1,
        input_mode: skip ? "skip" : inputMode,
        probe_depth: previousCoach?.probeDepth ?? 0,
        assessment_kind: assessment.kind,
      });
    }

    const state = await getRunnerState(id);
    if (!state) throw new HttpError(500, "Could not load the interview state.");

    return sseResponse(result.coachTurn?.content ?? "", {
      done: result.done,
      snapshot: state.snapshot,
      coachTurnId: result.coachTurn?.id ?? null,
      coachNote: result.coachTurn?.coachNote ?? null,
      coachTopicId: result.coachTurn?.topicId ?? null,
      reportUrl: result.done ? `/report/${assessment.id}` : null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
