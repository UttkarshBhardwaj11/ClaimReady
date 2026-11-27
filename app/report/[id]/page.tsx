import { notFound, redirect } from "next/navigation";
import { getReportBundle } from "@/lib/assessment";
import { getCurrentSession } from "@/lib/auth";
import ReportView from "./ReportView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Readiness report — ClaimReady",
};

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getCurrentSession();
  if (!session) redirect("/start?resume=1");

  let bundle;
  try {
    bundle = await getReportBundle(id);
  } catch {
    bundle = null;
  }
  if (!bundle) notFound();
  if (bundle.session.id !== session.id) notFound();

  return <ReportView bundle={bundle} />;
}
