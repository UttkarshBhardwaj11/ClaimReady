import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getStore } from "@/lib/db";
import { HttpError } from "@/lib/http";
import type { Session } from "@/lib/types";

export const SESSION_COOKIE = "claimready_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (!value) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET is required in production.");
    }
    return "claimready-dev-only-insecure-secret";
  }
  return value;
}

function sign(sessionId: string): string {
  return createHmac("sha256", secret()).update(sessionId).digest("base64url");
}

export function encodeSessionCookie(sessionId: string): string {
  return `${sessionId}.${sign(sessionId)}`;
}

export function decodeSessionCookie(value: string | undefined): string | null {
  if (!value) return null;
  const index = value.lastIndexOf(".");
  if (index <= 0) return null;
  const sessionId = value.slice(0, index);
  const provided = value.slice(index + 1);
  const expected = sign(sessionId);
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(providedBuffer, expectedBuffer)) return null;
  return sessionId;
}

export async function setSessionCookie(sessionId: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, encodeSessionCookie(sessionId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getCurrentSession(): Promise<Session | null> {
  const jar = await cookies();
  const sessionId = decodeSessionCookie(jar.get(SESSION_COOKIE)?.value);
  if (!sessionId) return null;
  const session = await getStore().getSession(sessionId);
  if (!session) return null;
  if (Date.now() - new Date(session.lastSeenAt).getTime() > 5 * 60 * 1000) {
    void getStore().updateSession(session.id, { lastSeenAt: new Date().toISOString() }).catch(() => {});
  }
  return session;
}

export async function requireSession(): Promise<Session> {
  const session = await getCurrentSession();
  if (!session) throw new HttpError(401, "Your session has expired. Start a new assessment.");
  return session;
}

export async function attachSessionByToken(token: string): Promise<Session | null> {
  const store = getStore();
  const session = await store.getSessionByToken(token);
  if (!session) return null;
  await setSessionCookie(session.id);
  await store.updateSession(session.id, { lastSeenAt: new Date().toISOString() });
  return session;
}
