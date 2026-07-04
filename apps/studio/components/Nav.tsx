import Link from "next/link";
import { ProjectSwitcher } from "./ProjectSwitcher";
import { ThemeToggle } from "./ThemeToggle";

interface Project {
  id: string;
  name: string;
}

export function Nav({
  projects,
  currentProjectId,
  email
}: {
  projects: Project[];
  currentProjectId: string;
  email: string;
}) {
  return (
    <header className="border-b border-slate-200 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <div className="flex items-center gap-4">
          <Link href={`/p/${currentProjectId}/issues`} className="text-sm font-bold text-slate-900 dark:text-white">
            DebugPilot Studio
          </Link>
          <ProjectSwitcher projects={projects} currentProjectId={currentProjectId} />
        </div>

        <div className="flex items-center gap-3">
          <Link
            href={`/p/${currentProjectId}/settings`}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            Settings
          </Link>
          <span className="text-sm text-slate-400 dark:text-slate-500">{email}</span>
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            >
              Sign out
            </button>
          </form>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
