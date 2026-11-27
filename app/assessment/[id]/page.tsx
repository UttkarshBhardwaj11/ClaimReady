import { notFound, redirect } from "next/navigation";
import { getRunnerState } from "@/lib/assessment";
import { getCurrentSession } from "@/lib/auth";
import AssessmentRunner from "./AssessmentRunner";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Assessment in progress — ClaimReady",
};

export default async function AssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getCurrentSession();
  if (!session) redirect("/start?resume=1");

  const state = await getRunnerState(id);
  if (!state) notFound();
  if (state.assessment.sessionId !== session.id) notFound();
  if (state.assessment.status === "complete") redirect(`/report/${id}`);

  return <AssessmentRunner initialState={state} />;
}
