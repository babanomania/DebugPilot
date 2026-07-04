import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db, projects } from "@/lib/db";
import { Nav } from "@/components/Nav";

export default async function ProjectLayout({
  children,
  params
}: {
  children: ReactNode;
  params: { projectId: string };
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { projectId } = params;
  const allProjects = await db.select({ id: projects.id, name: projects.name }).from(projects);
  const currentProject = allProjects.find((project) => project.id === projectId);

  if (!currentProject) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <Nav projects={allProjects} currentProjectId={projectId} email={session.email} />
      <div className="mx-auto max-w-6xl px-4 py-8">{children}</div>
    </div>
  );
}
