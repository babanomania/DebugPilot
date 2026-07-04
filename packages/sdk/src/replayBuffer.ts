import type { eventWithTime } from "@rrweb/types";
import type { ResolvedMaskingConfig } from "@debugpilot/masking";
import { buildMaskInputFn, buildMaskTextFn, computeBlockSelector } from "@debugpilot/masking/dom";
import { evictReplayEvents } from "./replayEviction.js";

export interface ReplayBufferOptions {
  bufferSeconds: number;
  maxBytes?: number;
  maskingConfig: ResolvedMaskingConfig;
}

function byteSizeOf(event: eventWithTime): number {
  return new TextEncoder().encode(JSON.stringify(event)).length;
}

/**
 * Wraps rrweb's `record()` (lazy-loaded on start()) with the circular eviction
 * policy from replayEviction.ts: retain `bufferSeconds` of events under a byte
 * cap, never cutting mid-incremental-stream.
 */
export class ReplayBuffer {
  private events: eventWithTime[] = [];
  private stopFn: (() => void) | null = null;
  private takeFullSnapshot: (() => void) | null = null;
  private readonly bufferSeconds: number;
  private readonly maxBytes: number;
  private readonly maskingConfig: ResolvedMaskingConfig;

  constructor(options: ReplayBufferOptions) {
    this.bufferSeconds = options.bufferSeconds;
    this.maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
    this.maskingConfig = options.maskingConfig;
  }

  async start(): Promise<void> {
    if (this.stopFn) return; // idempotent

    const rrweb = await import("rrweb");
    // A late resume() (after stop()) should not resurrect a stale buffer.
    if (this.stopFn) return;

    const checkoutEveryNms = Math.max(10_000, (this.bufferSeconds * 1000) / 4);
    const stop = rrweb.record({
      emit: (event) => this.handleEvent(event as eventWithTime),
      checkoutEveryNms,
      // rrweb only invokes maskTextFn/maskInputFn for nodes matching its own
      // maskTextSelector/maskInputOptions gates (default: password inputs only).
      // We want our own rule engine to make every masking decision, so we widen
      // both gates to "everything" and let maskTextFn/maskInputFn decide per node.
      maskTextSelector: "*",
      maskAllInputs: true,
      maskTextFn: buildMaskTextFn(this.maskingConfig),
      maskInputFn: buildMaskInputFn(this.maskingConfig),
      blockSelector: computeBlockSelector(this.maskingConfig)
    });
    this.stopFn = stop ?? (() => {});
    this.takeFullSnapshot = () => rrweb.record.takeFullSnapshot();
  }

  stop(): void {
    this.stopFn?.();
    this.stopFn = null;
    this.takeFullSnapshot = null;
  }

  snapshot(): eventWithTime[] {
    return [...this.events];
  }

  clear(): void {
    this.events = [];
  }

  private handleEvent(event: eventWithTime): void {
    this.events.push(event);
    const { events, needsFreshSnapshot } = evictReplayEvents(this.events, {
      maxAgeMs: this.bufferSeconds * 1000,
      maxBytes: this.maxBytes,
      now: Date.now(),
      sizeOf: byteSizeOf
    });
    this.events = events;
    if (needsFreshSnapshot) {
      this.takeFullSnapshot?.();
    }
  }
}
