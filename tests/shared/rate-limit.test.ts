import { describe, expect, it } from "vitest";
import {
  checkRateLimit,
  clearRateLimit,
  recordFailedAttempt,
} from "@/shared/lib/rate-limit";

describe("shared/lib/rate-limit", () => {
  it("allows up to 5 failures, blocks the 6th within window, resets after window and on clear", () => {
    const key = "login:test-user-1";
    const windowMs = 15 * 60 * 1000;
    const t0 = 1_700_000_000_000;

    clearRateLimit(key);

    for (let i = 0; i < 5; i += 1) {
      expect(checkRateLimit(key, { maxAttempts: 5, windowMs, now: t0 + i * 1000 }).allowed).toBe(true);
      recordFailedAttempt(key, { maxAttempts: 5, windowMs, now: t0 + i * 1000 });
    }

    const blocked = checkRateLimit(key, {
      maxAttempts: 5,
      windowMs,
      now: t0 + 10_000,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After window passes, allowed again
    const afterWindow = checkRateLimit(key, {
      maxAttempts: 5,
      windowMs,
      now: t0 + windowMs + 10_000,
    });
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(5);

    // Manual clear also resets immediately
    recordFailedAttempt(key, { maxAttempts: 5, windowMs, now: t0 });
    clearRateLimit(key);
    expect(
      checkRateLimit(key, { maxAttempts: 5, windowMs, now: t0 }).remaining,
    ).toBe(5);
  });
});
