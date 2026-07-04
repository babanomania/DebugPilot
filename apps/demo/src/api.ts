import type { BugMode, WizardState } from "./types";

export interface SubmitResult {
  status: "ok";
  policyId: string;
}

const CLIENT_TIMEOUT_MS = 5_000;

export async function submitApplication(
  data: Pick<WizardState, "quote" | "details" | "payment"> & { referenceId: string },
  bug: BugMode
): Promise<SubmitResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const url = bug ? `/api/submit?bug=${encodeURIComponent(bug)}` : "/api/submit";
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`submit_failed_${response.status}`);
    }

    return (await response.json()) as SubmitResult;
  } finally {
    clearTimeout(timeoutId);
  }
}
