export interface RingBufferOptions {
  maxAgeMs: number;
  maxEntries?: number;
  now?: () => number;
}

/**
 * Time-bounded (and optionally count-bounded) buffer for breadcrumbs/network/console
 * entries. Eviction happens on every push and on snapshot() so callers always see a
 * view trimmed to `maxAgeMs`, regardless of how long ago the last push was.
 */
export class RingBuffer<T extends { timestamp: number }> {
  private entries: T[] = [];
  private readonly now: () => number;

  constructor(private readonly options: RingBufferOptions) {
    this.now = options.now ?? Date.now;
  }

  push(entry: T): void {
    this.entries.push(entry);
    this.evict();
  }

  snapshot(): T[] {
    this.evict();
    return [...this.entries];
  }

  clear(): void {
    this.entries = [];
  }

  private evict(): void {
    const cutoff = this.now() - this.options.maxAgeMs;
    let dropCount = 0;
    while (dropCount < this.entries.length && this.entries[dropCount]!.timestamp < cutoff) {
      dropCount++;
    }
    if (dropCount > 0) {
      this.entries.splice(0, dropCount);
    }

    const maxEntries = this.options.maxEntries;
    if (maxEntries !== undefined && this.entries.length > maxEntries) {
      this.entries.splice(0, this.entries.length - maxEntries);
    }
  }
}
