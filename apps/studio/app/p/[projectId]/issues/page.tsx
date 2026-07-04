import Link from "next/link";
import { fetchIssuesList } from "@/lib/issues";
import { IssueFilters } from "@/components/IssueFilters";
import { LayerBadge, SeverityBadge, StateBadge, Badge } from "@/components/Badge";
import { Sparkline } from "@/components/Sparkline";

function formatRelativeTime(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.round(diffMs / 60_000);
  if (diffMinutes < 1) return "just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}

export default async function IssuesPage({
  params,
  searchParams
}: {
  params: { projectId: string };
  searchParams: { state?: string; layer?: string; severity?: string };
}) {
  const issueRows = await fetchIssuesList(params.projectId, searchParams);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Issues</h1>
        <IssueFilters />
      </div>

      {issueRows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No issues match these filters yet.
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-700 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Issue</th>
                <th className="px-4 py-3 font-medium">State</th>
                <th className="px-4 py-3 font-medium">Layer</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Users</th>
                <th className="px-4 py-3 font-medium">Frequency</th>
                <th className="px-4 py-3 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {issueRows.map((issue) => (
                <tr key={issue.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                  <td className="max-w-sm px-4 py-3">
                    <Link
                      href={`/p/${params.projectId}/issues/${issue.id}`}
                      className="font-medium text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                    >
                      {issue.summary ?? `Issue ${issue.signature.slice(0, 8)}`}
                    </Link>
                    {issue.regression && (
                      <span className="ml-2">
                        <Badge color="red">regression</Badge>
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StateBadge state={issue.state} />
                  </td>
                  <td className="px-4 py-3">
                    <LayerBadge layer={issue.layer} />
                  </td>
                  <td className="px-4 py-3">
                    <SeverityBadge severity={issue.severity} />
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{issue.distinctUserCount}</td>
                  <td className="px-4 py-3">
                    <Sparkline counts={issue.dailyCounts} />
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                    {formatRelativeTime(issue.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
