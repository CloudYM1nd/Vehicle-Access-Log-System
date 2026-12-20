/**
 * In-memory sliding-window login brute-force limiter.
 * Protects /api/auth/login against password guessing and credential stuffing
 * in single-node on-premise / air-gapped deployments without external Redis.
 */

interface AttemptBucket {
  timestamps: number[];
  blockedUntil: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSec: number;
  reason?: "USER_LOCKED" | "IP_LOCKED";
}

export interface LoginRateLimiterOptions {
  windowMs?: number;
  lockoutMs?: number;
  maxUserFailures?: number;
  maxIpFailures?: number;
  maxTrackedKeys?: number;
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const DEFAULT_MAX_USER_FAILURES = 8;
const DEFAULT_MAX_IP_FAILURES = 30;
const DEFAULT_MAX_TRACKED_KEYS = 10_000;

export function extractClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "local";
}

export function createLoginRateLimiter(options: LoginRateLimiterOptions = {}) {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const lockoutMs = options.lockoutMs ?? DEFAULT_LOCKOUT_MS;
  const maxUserFailures = options.maxUserFailures ?? DEFAULT_MAX_USER_FAILURES;
  const maxIpFailures = options.maxIpFailures ?? DEFAULT_MAX_IP_FAILURES;
  const maxTrackedKeys = options.maxTrackedKeys ?? DEFAULT_MAX_TRACKED_KEYS;

  const buckets = new Map<string, AttemptBucket>();

  function pruneIfNeeded(now: number) {
    if (buckets.size <= maxTrackedKeys) return;
    for (const [key, bucket] of buckets.entries()) {
      const active = bucket.timestamps.filter((t) => now - t < windowMs);
      if (active.length === 0 && bucket.blockedUntil <= now) {
        buckets.delete(key);
      } else {
        bucket.timestamps = active;
      }
    }
    // Hard cap fallback: evict oldest keys if still above cap
    while (buckets.size > maxTrackedKeys) {
      const oldestKey = buckets.keys().next().value;
      if (!oldestKey) break;
      buckets.delete(oldestKey);
    }
  }

  function getBucket(key: string, now: number): AttemptBucket {
    const existing = buckets.get(key);
    if (!existing) {
      const fresh: AttemptBucket = { timestamps: [], blockedUntil: 0 };
      buckets.set(key, fresh);
      return fresh;
    }
    existing.timestamps = existing.timestamps.filter((t) => now - t < windowMs);
    if (existing.blockedUntil <= now) {
      existing.blockedUntil = 0;
    }
    return existing;
  }

  function normalizeUserKey(username: string): string {
    return `user:${username.trim().toLowerCase().slice(0, 64)}`;
  }

  function normalizeIpKey(ip: string): string {
    return `ip:${ip.trim().toLowerCase().slice(0, 64) || "local"}`;
  }

  return {
    check(ip: string, username: string, now: number = Date.now()): RateLimitCheckResult {
      const userKey = normalizeUserKey(username);
      const ipKey = normalizeIpKey(ip);

      const userBucket = buckets.get(userKey);
      if (userBucket && userBucket.blockedUntil > now) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((userBucket.blockedUntil - now) / 1000)),
          reason: "USER_LOCKED",
        };
      }

      const ipBucket = buckets.get(ipKey);
      if (ipBucket && ipBucket.blockedUntil > now) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((ipBucket.blockedUntil - now) / 1000)),
          reason: "IP_LOCKED",
        };
      }

      return { allowed: true, retryAfterSec: 0 };
    },

    recordFailure(
      ip: string,
      username: string,
      now: number = Date.now(),
    ): RateLimitCheckResult {
      pruneIfNeeded(now);

      const userBucket = getBucket(normalizeUserKey(username), now);
      userBucket.timestamps.push(now);
      if (userBucket.timestamps.length >= maxUserFailures) {
        userBucket.blockedUntil = now + lockoutMs;
      }

      const ipBucket = getBucket(normalizeIpKey(ip), now);
      ipBucket.timestamps.push(now);
      if (ipBucket.timestamps.length >= maxIpFailures) {
        ipBucket.blockedUntil = now + lockoutMs;
      }

      return this.check(ip, username, now);
    },

    recordSuccess(username: string): void {
      buckets.delete(normalizeUserKey(username));
    },

    clear(): void {
      buckets.clear();
    },
  };
}

// Singleton shared across login route invocations inside the Node.js process
const globalForRateLimit = globalThis as unknown as {
  valLoginRateLimiter?: ReturnType<typeof createLoginRateLimiter>;
};

export const loginRateLimiter =
  globalForRateLimit.valLoginRateLimiter ?? createLoginRateLimiter();

if (!globalForRateLimit.valLoginRateLimiter) {
  globalForRateLimit.valLoginRateLimiter = loginRateLimiter;
}
