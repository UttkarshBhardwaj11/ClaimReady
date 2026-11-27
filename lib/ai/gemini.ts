import type { ZodType } from "zod";

export type AiMode = "gemini" | "offline";

export function aiMode(): AiMode {
  return process.env.GEMINI_API_KEY ? "gemini" : "offline";
}

export function aiModel(): string {
  return process.env.GEMINI_MODEL || "gemini-2.5-flash";
}

type GeminiOptions = {
  system: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
};

type GeminiPart = { text?: string };
type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
};

function extractText(payload: GeminiResponse): string {
  return (payload.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();
}

function parseJsonLoose(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGemini(options: GeminiOptions, json: boolean): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = aiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: options.system }] },
    contents: [{ role: "user", parts: [{ text: options.prompt }] }],
    generationConfig: {
      temperature: options.temperature ?? 0.2,
      maxOutputTokens: options.maxOutputTokens ?? 2048,
      ...(json ? { responseMimeType: "application/json" } : {}),
    },
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 12_000),
    });
    if (!response.ok) {
      console.warn(`[claimready] Gemini request failed: ${response.status}`);
      return null;
    }
    const payload = (await response.json()) as GeminiResponse;
    if (payload.promptFeedback?.blockReason) return null;
    const text = extractText(payload);
    return text.length > 0 ? text : null;
  } catch (error) {
    console.warn(`[claimready] Gemini request error: ${error instanceof Error ? error.message : "unknown"}`);
    return null;
  }
}

export async function geminiJson<T>(
  options: GeminiOptions,
  schema: ZodType<T>,
): Promise<T | null> {
  if (!process.env.GEMINI_API_KEY) return null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const raw = await callGemini(
      {
        ...options,
        temperature: attempt === 0 ? options.temperature : 0,
      },
      true,
    );
    if (!raw) continue;
    const parsed = parseJsonLoose(raw);
    if (!parsed) continue;
    const validated = schema.safeParse(parsed);
    if (validated.success) return validated.data;
  }
  return null;
}

export async function geminiText(options: GeminiOptions): Promise<string | null> {
  return callGemini(options, false);
}
