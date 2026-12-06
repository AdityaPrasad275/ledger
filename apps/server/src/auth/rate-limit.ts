export interface LoginRateLimiter {
  isLimited(key: string): boolean;
  recordFailure(key: string): void;
  reset(key: string): void;
}

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

/**
 * In-memory only. That is enough for one machine, which is the deployment
 * shape. The clock is injectable so tests do not have to wait fifteen minutes.
 */
export function createLoginRateLimiter(
  options: { windowMs?: number; maxAttempts?: number; now?: () => number } = {},
): LoginRateLimiter {
  const windowMs = options.windowMs ?? WINDOW_MS;
  const maxAttempts = options.maxAttempts ?? MAX_ATTEMPTS;
  const now = options.now ?? Date.now;
  const attempts = new Map<string, { count: number; resetAt: number }>();

  return {
    isLimited(key) {
      const record = attempts.get(key);
      return record !== undefined && record.resetAt > now() && record.count >= maxAttempts;
    },

    recordFailure(key) {
      const timestamp = now();
      const record = attempts.get(key);

      if (record && record.resetAt > timestamp) {
        record.count += 1;
      } else {
        attempts.set(key, { count: 1, resetAt: timestamp + windowMs });
      }
    },

    reset(key) {
      attempts.delete(key);
    },
  };
}
