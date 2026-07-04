import type { AttachedReport } from "@/lib/issueDetail";

function formatDateTime(date: Date): string {
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function AttachedReports({ reports }: { reports: AttachedReport[] }) {
  if (reports.length === 0) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">No reports attached.</p>;
  }

  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
        <tr>
          <th className="py-1 pr-4 font-medium">Report</th>
          <th className="py-1 pr-4 font-medium">User</th>
          <th className="py-1 pr-4 font-medium">App version</th>
          <th className="py-1 font-medium">Received</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
        {reports.map((report) => (
          <tr key={report.id}>
            <td className="py-1.5 pr-4 font-mono text-xs text-slate-500 dark:text-slate-400">
              {report.id.slice(0, 8)}
            </td>
            <td className="py-1.5 pr-4 text-slate-700 dark:text-slate-300">{report.userId ?? "anonymous"}</td>
            <td className="py-1.5 pr-4 text-slate-700 dark:text-slate-300">{report.appVersion ?? "—"}</td>
            <td className="py-1.5 text-slate-500 dark:text-slate-400">{formatDateTime(report.createdAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
