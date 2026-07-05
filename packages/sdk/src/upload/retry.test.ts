import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RetryableError, retryWithJitter } from "./retry.js";

describe("retryWithJitter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the result immediately on first success, no delay incurred", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    const result = await retryWithJitter(fn);
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries a retryable failure and succeeds on a later attempt", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new RetryableError("network_down", true))
      .mockRejectedValueOnce(new RetryableError("network_down", true))
      .mockResolvedValue("ok");

    const promise = retryWithJitter(fn, { maxAttempts: 3, baseDelayMs: 100 });
    await vi.runAllTimersAsync();

    expect(await promise).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("gives up after maxAttempts and throws the last error", async () => {
    const fn = vi.fn().mockRejectedValue(new RetryableError("still_down", true));

    const promise = retryWithJitter(fn, { maxAttempts: 3, baseDelayMs: 10 });
    const assertion = expect(promise).rejects.toThrow("still_down");
    await vi.runAllTimersAsync();

    await assertion;
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("does not retry a non-retryable error — fails on the first attempt", async () => {
    const fn = vi.fn().mockRejectedValue(new RetryableError("bad_project_key", false));

    await expect(retryWithJitter(fn, { maxAttempts: 5 })).rejects.toThrow("bad_project_key");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("treats a plain (non-RetryableError) throw as retryable by default", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue("ok");

    const promise = retryWithJitter(fn, { maxAttempts: 2, baseDelayMs: 10 });
    await vi.runAllTimersAsync();

    expect(await promise).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("delays are bounded by baseDelayMs * 2^attempt (full jitter)", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new RetryableError("down", true))
      .mockResolvedValue("ok");

    const setTimeoutSpy = vi.spyOn(global, "setTimeout");
    const promise = retryWithJitter(fn, { maxAttempts: 2, baseDelayMs: 100 });
    await vi.runAllTimersAsync();
    await promise;

    const delayArg = setTimeoutSpy.mock.calls[0]![1] as number;
    expect(delayArg).toBeGreaterThanOrEqual(0);
    expect(delayArg).toBeLessThan(100); // baseDelayMs * 2^0
  });
});
