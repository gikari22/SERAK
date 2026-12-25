export interface RateLimitOptions {
  maxAttempts?: number;
  windowMs?: number;
  now?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 menit

const attemptBuckets = new Map<string, number[]>();

function pruneExpired(
  timestamps: number[],
  windowMs: number,
  now: number,
): number[] {
  const cutoff = now - windowMs;
  return timestamps.filter((ts) => ts > cutoff);
}

export function checkRateLimit(
  key: string,
  options: RateLimitOptions = {},
): RateLimitResult {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const now = options.now ?? Date.now();

  const existing = attemptBuckets.get(key) ?? [];
  const active = pruneExpired(existing, windowMs, now);

  if (active.length === 0) {
    attemptBuckets.delete(key);
  } else {
    attemptBuckets.set(key, active);
  }

  if (active.length >= maxAttempts) {
    const oldest = active[0] ?? now;
    const retryAfterMs = Math.max(0, oldest + windowMs - now);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
      remaining: 0,
    };
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, maxAttempts - active.length),
  };
}

export function recordFailedAttempt(
  key: string,
  options: RateLimitOptions = {},
): void {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const now = options.now ?? Date.now();

  const existing = attemptBuckets.get(key) ?? [];
  const active = pruneExpired(existing, windowMs, now);
  active.push(now);
  attemptBuckets.set(key, active);
}

export function clearRateLimit(key: string): void {
  attemptBuckets.delete(key);
}
