import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchIssueDetail } from "@/lib/issueDetail";
import { Badge, LayerBadge, SeverityBadge, StateBadge } from "@/components/Badge";
import { ReplaySection } from "@/components/ReplaySection";
import { ScriptViewer } from "@/components/ScriptViewer";
import { PipelineTrace } from "@/components/PipelineTrace";
import { AttachedReports } from "@/components/AttachedReports";
import { MarkFixedForm } from "@/components/MarkFixedForm";
import { VerificationProgress } from "@/components/VerificationProgress";

export default async function IssueDetailPage({
  params
}: {
  params: { projectId: string; issueId: string };
}) {
  const detail = await fetchIssueDetail(params.issueId);
  if (!detail || detail.issue.projectId !== params.projectId) {
    notFound();
  }

  const { issue, attachedReports, latestReportId, timeline, traceEvents, verificationProgress } = detail;
  const reproSteps = (issue.reproSteps as Array<{ step: number; description: string; timelineLine: number }> | null) ?? [];

  return (
    <div className="space-y-6">
      <Link
        href={`/p/${params.projectId}/issues`}
        className="text-sm text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
      >
        ← Back to issues
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StateBadge state={issue.state} />
            <LayerBadge layer={issue.layer} />
            <SeverityBadge severity={issue.severity} />
            {issue.regression && <Badge color="red">regression</Badge>}
          </div>
          <h1 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
            {issue.summary ?? `Issue ${issue.signature.slice(0, 8)}`}
          </h1>
          <p className="mt-1 font-mono text-xs text-slate-400 dark:text-slate-500">{issue.signature}</p>
        </div>
        <MarkFixedForm issueId={issue.id} currentFixVersion={issue.fixVersion} />
      </div>

      {verificationProgress && issue.fixVersion && (
        <VerificationProgress progress={verificationProgress} fixVersion={issue.fixVersion} />
      )}

      {latestReportId && (
        <section>
          <ReplaySection reportId={latestReportId} reproSteps={reproSteps} timeline={timeline} />
        </section>
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Playwright script</h2>
        <ScriptViewer deterministicScript={issue.deterministicScript} refinedScript={issue.refinedScript} />
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Pipeline trace</h2>
          <PipelineTrace events={traceEvents} />
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Attached reports</h2>
          <AttachedReports reports={attachedReports} />
        </section>
      </div>
    </div>
  );
}
