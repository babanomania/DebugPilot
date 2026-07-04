/**
 * rrweb's EventType.FullSnapshot. Hardcoded rather than imported so this module
 * stays pure logic — testable without touching the (lazy-loaded) rrweb package.
 * Value is part of rrweb's stable wire format: DomContentLoaded=0, Load=1,
 * FullSnapshot=2, IncrementalSnapshot=3, Meta=4, Custom=5, Plugin=6.
 */
export const FULL_SNAPSHOT_EVENT_TYPE = 2;
/** rrweb's EventType.Meta — always emitted immediately before a FullSnapshot. */
export const META_EVENT_TYPE = 4;

export interface ReplayEventLike {
  type: number;
  timestamp: number;
}

export interface EvictReplayEventsOptions<T> {
  maxAgeMs: number;
  maxBytes: number;
  now: number;
  sizeOf: (event: T) => number;
}

export interface EvictReplayEventsResult<T> {
  events: T[];
  /** True if the resulting buffer no longer starts on a full-snapshot boundary. */
  needsFreshSnapshot: boolean;
}

function snapshotIndices<T extends ReplayEventLike>(events: T[]): number[] {
  const indices: number[] = [];
  events.forEach((event, index) => {
    if (event.type === FULL_SNAPSHOT_EVENT_TYPE) indices.push(index);
  });
  return indices;
}

/**
 * Trims replay events to `maxAgeMs` and `maxBytes`, but only ever cuts at a
 * full-snapshot boundary — never mid-incremental-stream, since incremental
 * events are meaningless without the snapshot they're diffed against.
 * If no safe boundary exists yet, eviction is skipped for that pass and
 * `needsFreshSnapshot` signals the caller to request one (rrweb's
 * `record.takeFullSnapshot()`) so a boundary becomes available next time.
 */
export function evictReplayEvents<T extends ReplayEventLike>(
  events: T[],
  options: EvictReplayEventsOptions<T>
): EvictReplayEventsResult<T> {
  let result = events;

  const ageCutoff = options.now - options.maxAgeMs;
  const ageIndices = snapshotIndices(result);
  let ageTrimIndex = -1;
  for (let i = ageIndices.length - 1; i >= 0; i--) {
    const idx = ageIndices[i]!;
    if (result[idx]!.timestamp <= ageCutoff) {
      ageTrimIndex = idx;
      break;
    }
  }
  if (ageTrimIndex > 0) {
    result = result.slice(ageTrimIndex);
  }

  let totalBytes = result.reduce((sum, event) => sum + options.sizeOf(event), 0);
  while (totalBytes > options.maxBytes) {
    const indices = snapshotIndices(result);
    const nextBoundary = indices.find((idx) => idx > 0);
    if (nextBoundary === undefined) break;
    result = result.slice(nextBoundary);
    totalBytes = result.reduce((sum, event) => sum + options.sizeOf(event), 0);
  }

  const needsFreshSnapshot = result.length > 0 && !startsOnSnapshotBoundary(result);

  return { events: result, needsFreshSnapshot };
}

/** A valid leading boundary is either a bare FullSnapshot, or the canonical Meta+FullSnapshot pair. */
function startsOnSnapshotBoundary<T extends ReplayEventLike>(events: T[]): boolean {
  if (events[0]!.type === FULL_SNAPSHOT_EVENT_TYPE) return true;
  return events[0]!.type === META_EVENT_TYPE && events[1]?.type === FULL_SNAPSHOT_EVENT_TYPE;
}
