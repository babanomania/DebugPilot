import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { BreadcrumbSchema, ErrorTriggerSchema, NetworkEntrySchema } from "@debugpilot/shared";
import type { IssueNotification } from "@debugpilot/shared";
import { db, issues, reports as reportsTable } from "../db.js";
import { attachOrCreateIssue } from "./deduper.js";
import { computeSignature } from "./signature.js";
import { buildEnrichedTimeline, type EnrichedTimeline } from "./enricher.js";
import { computeBlastRadius, fetchReportsMetaForIssue, type BlastRadiusResult } from "./blastRadius.js";
import { fetchProjectSettings } from "./projectSettings.js";
import { triageIssue, type TriageOutcome } from "./triager.js";
import { reportIssue, type ReporterResult } from "./reporter.js";
import { generateScripts, type ScriptGenResult } from "./scriptgen.js";
import { buildStudioIssueUrl, sendSlackNotification } from "./router.js";
import { traceNode } from "./trace.js";

interface ReportRow {
  id: string;
  projectId: string;
  appVersion: string | null;
  breadcrumbs: unknown;
  network: unknown;
  console: unknown;
  trigger: unknown;
}

async function loadReportRow(reportId: string): Promise<ReportRow> {
  const [row] = await db.select().from(reportsTable).where(eq(reportsTable.id, reportId)).limit(1);
  if (!row) {
    throw new Error(`report ${reportId} not found`);
  }
  return row;
}

const PipelineState = Annotation.Root({
  reportId: Annotation<string>,
  report: Annotation<ReportRow>,
  signature: Annotation<string>,
  issueId: Annotation<string>,
  isNewIssue: Annotation<boolean>,
  regression: Annotation<boolean>,
  enriched: Annotation<EnrichedTimeline>,
  blastRadius: Annotation<BlastRadiusResult>,
  triage: Annotation<TriageOutcome>,
  reporterResult: Annotation<ReporterResult>,
  scripts: Annotation<ScriptGenResult>
});

type PipelineStateType = typeof PipelineState.State;

async function loadNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "load", async () => ({
    report: await loadReportRow(state.reportId)
  }));
}

async function dedupeNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "deduper", async () => {
    const breadcrumbs = z.array(BreadcrumbSchema).parse(state.report.breadcrumbs);
    const trigger = ErrorTriggerSchema.parse(state.report.trigger);
    const signature = computeSignature({ trigger, breadcrumbs });

    const { issueId, isNewIssue, regression } = await attachOrCreateIssue({
      reportId: state.reportId,
      projectId: state.report.projectId,
      appVersion: state.report.appVersion,
      signature
    });

    return { signature, issueId, isNewIssue, regression };
  });
}

async function enrichNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "enricher", async () => ({
    enriched: await buildEnrichedTimeline({
      id: state.report.id,
      breadcrumbs: state.report.breadcrumbs,
      network: state.report.network,
      console: state.report.console,
      trigger: state.report.trigger
    })
  }));
}

async function blastRadiusNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "blastRadius", async () => {
    const trigger = ErrorTriggerSchema.parse(state.report.trigger);
    const normalizedEndpoint = trigger.kind === "http" ? trigger.normalizedEndpoint : undefined;
    const [meta, settings] = await Promise.all([
      fetchReportsMetaForIssue(state.issueId),
      fetchProjectSettings(state.report.projectId)
    ]);
    return {
      blastRadius: computeBlastRadius(meta, normalizedEndpoint, settings.conversionCriticalRoutes)
    };
  });
}

async function triagerNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "triager", async () => ({
    triage: await triageIssue({
      timeline: state.enriched.timeline,
      stats: state.enriched.stats,
      blastRadius: state.blastRadius
    })
  }));
}

async function reporterNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "reporter", async () => ({
    reporterResult: await reportIssue({ timeline: state.enriched.timeline })
  }));
}

async function scriptGenNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "scriptgen", async () => {
    const breadcrumbs = z.array(BreadcrumbSchema).parse(state.report.breadcrumbs);
    const network = z.array(NetworkEntrySchema).parse(state.report.network);
    const trigger = ErrorTriggerSchema.parse(state.report.trigger);
    return { scripts: await generateScripts({ breadcrumbs, network, trigger }) };
  });
}

async function persistAndRouteNode(state: PipelineStateType): Promise<Partial<PipelineStateType>> {
  return traceNode(state.reportId, "router", async () => {
    await db
      .update(issues)
      .set({
        layer: state.triage.layer,
        severity: state.triage.severity,
        summary: state.reporterResult.summary,
        reproSteps: state.reporterResult.steps,
        deterministicScript: state.scripts.deterministicScript,
        refinedScript: state.scripts.refinedScript,
        updatedAt: new Date(),
        // Only a freshly-created issue transitions open -> triaged here; a
        // regression's "reopened" state (set by the deduper) is left alone,
        // and re-triaging an already-triaged issue doesn't change its state.
        ...(state.isNewIssue ? { state: "triaged" as const } : {})
      })
      .where(eq(issues.id, state.issueId));

    if (state.isNewIssue || state.regression) {
      const notification: IssueNotification = {
        issueId: state.issueId,
        projectId: state.report.projectId,
        event: state.regression ? "regression_reopened" : "issue_created",
        layer: state.triage.layer,
        severity: state.triage.severity,
        summary: state.reporterResult.summary,
        studioUrl: buildStudioIssueUrl(state.report.projectId, state.issueId),
        reportId: state.regression ? state.reportId : undefined
      };
      const settings = await fetchProjectSettings(state.report.projectId);
      try {
        await sendSlackNotification(notification, settings.slackWebhookUrl);
      } catch (err) {
        // Slack is a notification side-channel (CLAUDE.md §7: "v1 ships Slack
        // only"), not the core deliverable — a dead/misconfigured webhook must
        // never fail the whole triage job when the issue itself (layer,
        // severity, summary, repro steps, scripts, all already persisted
        // above) triaged successfully. Otherwise a bad webhook URL would keep
        // failing this job on every BullMQ retry forever, discarding real,
        // already-completed work.
        console.error(`Slack notification failed for issue ${state.issueId}:`, err);
      }
    }

    return {};
  });
}

const compiledGraph = new StateGraph(PipelineState)
  .addNode("load", loadNode)
  .addNode("deduper", dedupeNode)
  .addNode("enricher", enrichNode)
  .addNode("blast_radius", blastRadiusNode)
  .addNode("triager", triagerNode)
  .addNode("reporter", reporterNode)
  .addNode("scriptgen", scriptGenNode)
  .addNode("router", persistAndRouteNode)
  .addEdge(START, "load")
  .addEdge("load", "deduper")
  .addEdge("deduper", "enricher")
  .addEdge("enricher", "blast_radius")
  .addEdge("blast_radius", "triager")
  .addEdge("triager", "reporter")
  .addEdge("reporter", "scriptgen")
  .addEdge("scriptgen", "router")
  .addEdge("router", END)
  .compile();

export async function runTriagePipeline(reportId: string): Promise<PipelineStateType> {
  return compiledGraph.invoke({ reportId }) as Promise<PipelineStateType>;
}
