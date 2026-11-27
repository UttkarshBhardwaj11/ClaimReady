import { setSessionCookie } from "@/lib/auth";
import { logSessionEvent } from "@/lib/analytics";
import { getStore } from "@/lib/db";
import { newId } from "@/lib/db/store";
import { assertSameOrigin, errorResponse, HttpError, json } from "@/lib/http";
import { normalizeWhitespace, redactPII } from "@/lib/resume/pii";
import { parseResumeFile, ResumeParseError } from "@/lib/resume/parse";
import { extractClaims } from "@/lib/resume/claims";
import type { NewClaim } from "@/lib/db/store";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 60_000;

export async function POST(request: Request) {
  const startedAt = Date.now();
  try {
    assertSameOrigin(request);

    let text = "";
    let filename: string | null = null;
    let mimeType: string | null = null;
    let source: "pdf" | "docx" | "paste" = "paste";
    let consentAnalytics = true;

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      consentAnalytics = form.get("consentAnalytics") !== "false";
      const pasted = form.get("text");
      const file = form.get("file");

      if (typeof pasted === "string" && pasted.trim().length >= 40) {
        text = normalizeWhitespace(pasted);
        source = "paste";
      } else if (file && typeof file !== "string") {
        if (file.size > MAX_BYTES) {
          throw new HttpError(413, "That file is over 5 MB. Upload a smaller PDF/DOCX, or paste the text.");
        }
        const buffer = Buffer.from(await file.arrayBuffer());
        const parsed = await parseResumeFile(buffer, file.name || "resume", file.type || null);
        text = parsed.text;
        source = parsed.source;
        filename = file.name || null;
        mimeType = file.type || null;
      } else {
        throw new HttpError(400, "Upload a PDF/DOCX or paste your resume text.");
      }
    } else {
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body) throw new HttpError(400, "Expected a resume file or text.");
      consentAnalytics = body.consentAnalytics !== false;
      if (typeof body.text !== "string") throw new HttpError(400, "Resume text is required.");
      text = normalizeWhitespace(body.text);
      source = "paste";
    }

    if (text.length < 60) {
      throw new HttpError(400, "That resume looked too short to assess. Add more detail or paste the full text.");
    }
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT);

    const redacted = redactPII(text);
    const store = getStore();
    const session = await store.createSession({
      consentAnalytics,
      resumeFilename: filename,
      resumeText: text,
      resumeRedacted: redacted,
    });

    await store.insertResume({
      sessionId: session.id,
      filename,
      mimeType,
      rawText: text,
      redactedText: redacted,
      parseSource: source,
    });

    const extraction = await extractClaims(redacted, null);
    const claims: NewClaim[] = extraction.claims.map((claim, index) => ({
      ...claim,
      id: newId(),
      sessionId: session.id,
      origin: "resume",
      status: "active",
      sortOrder: index,
    }));
    await store.insertClaims(claims);
    const storedClaims = await store.listClaims(session.id);
    await setSessionCookie(session.id);

    await logSessionEvent(session, "resume_uploaded", {
      file_type: source,
      claims_count: claims.length,
      parse_latency_ms: Date.now() - startedAt,
      fallback_used: false,
      engine: extraction.meta.engine,
    });

    return json({
      sessionId: session.id,
      claims: storedClaims,
      meta: extraction.meta,
      parseSource: source,
    });
  } catch (error) {
    if (error instanceof ResumeParseError) {
      return json({ error: error.message, fallback: "paste" }, { status: 422 });
    }
    return errorResponse(error);
  }
}
