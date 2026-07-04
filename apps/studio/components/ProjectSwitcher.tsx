"use client";

import { useRouter } from "next/navigation";

interface Project {
  id: string;
  name: string;
}

export function ProjectSwitcher({ projects, currentProjectId }: { projects: Project[]; currentProjectId: string }) {
  const router = useRouter();

  return (
    <select
      aria-label="Switch project"
      value={currentProjectId}
      onChange={(e) => router.push(`/p/${e.target.value}/issues`)}
      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 shadow-sm
        focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30
        dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
    >
      {projects.map((project) => (
        <option key={project.id} value={project.id}>
          {project.name}
        </option>
      ))}
    </select>
  );
}
