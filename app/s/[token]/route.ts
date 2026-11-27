import { NextResponse } from "next/server";
import { attachSessionByToken } from "@/lib/auth";
import { getLatestAssessment } from "@/lib/assessment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const session = await attachSessionByToken(token);
  if (!session) {
    return NextResponse.redirect(new URL("/?link=invalid", request.url));
  }

  const latest = await getLatestAssessment(session.id);
  if (!latest) return NextResponse.redirect(new URL("/start", request.url));
  const target = latest.status === "complete" ? `/report/${latest.id}` : `/assessment/${latest.id}`;
  return NextResponse.redirect(new URL(target, request.url));
}
