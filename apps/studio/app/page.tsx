import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db, projects } from "@/lib/db";

export default async function HomePage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const allProjects = await db.select({ id: projects.id }).from(projects).limit(1);
  if (allProjects.length === 0) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No projects yet. Seed one with <code>pnpm db:seed</code>.
        </p>
      </main>
    );
  }

  redirect(`/p/${allProjects[0]!.id}/issues`);
}
