/** Tracks last-fired times per signature so a repeated trigger doesn't re-prompt (PLAN.md §3.4). */
export class TriggerDebouncer {
  private lastFiredAt = new Map<string, number>();

  constructor(
    private readonly windowMs: number,
    private readonly now: () => number = Date.now
  ) {}

  /** Returns true (and records this firing) if `signature` is outside the debounce window. */
  shouldFire(signature: string): boolean {
    const now = this.now();
    const last = this.lastFiredAt.get(signature);
    if (last !== undefined && now - last < this.windowMs) {
      return false;
    }
    this.lastFiredAt.set(signature, now);
    return true;
  }
}
