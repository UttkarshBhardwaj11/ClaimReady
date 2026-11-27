import { getStore } from "@/lib/db";
import type { Session } from "@/lib/types";

export async function logEvent(
  sessionId: string | null,
  name: string,
  properties: Record<string, unknown> = {},
): Promise<void> {
  try {
    await getStore().insertEvent(sessionId, name, properties);
  } catch (error) {
    // Analytics must never break the product loop.
    console.warn(`[claimready] analytics event failed: ${name}`, error instanceof Error ? error.message : "");
  }
}

export async function logSessionEvent(
  session: Session | null,
  name: string,
  properties: Record<string, unknown> = {},
): Promise<void> {
  if (session && !session.consentAnalytics) return;
  await logEvent(session?.id ?? null, name, properties);
}
