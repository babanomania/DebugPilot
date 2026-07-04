import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, projects } from "@/lib/db";
import { ProjectSettingsForm } from "@/components/ProjectSettingsForm";

export default async function SettingsPage({ params }: { params: { projectId: string } }) {
  const [project] = await db.select().from(projects).where(eq(projects.id, params.projectId)).limit(1);
  if (!project) {
    notFound();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-900 dark:text-white">Project settings</h1>
      <ProjectSettingsForm
        projectId={project.id}
        apiKey={project.apiKey}
        conversionCriticalRoutes={project.conversionCriticalRoutes ?? []}
        slackWebhookUrl={project.slackWebhookUrl}
        verificationMinSessions={project.verificationMinSessions}
        verificationMinHours={project.verificationMinHours}
      />
    </div>
  );
}
