/**
 * Rate limiter — in-memory token bucket per NFR-SEC04.
 * Production deployments should back this with Redis; for the MVP we use a
 * process-local Map. Two limit dimensions: per-API-key and per-IP.
 */
import { RateLimitError } from '@/lib/errors';

interface Bucket {
  tokens: number;
  lastRefill: number;
}

const IP_LIMIT = parseInt(process.env.RATE_LIMIT_IP_PER_MIN || '60', 10);   // 60/min per IP
const KEY_LIMIT = parseInt(process.env.RATE_LIMIT_KEY_PER_MIN || '600', 10); // 600/min per user/key

const buckets = new Map<string, Bucket>();

function refill(b: Bucket, capacity: number): void {
  const now = Date.now();
  const elapsed = (now - b.lastRefill) / 1000;
  const refillRate = capacity / 60; // tokens per second
  b.tokens = Math.min(capacity, b.tokens + elapsed * refillRate);
  b.lastRefill = now;
}

function consume(key: string, capacity: number): boolean {
  let b = buckets.get(key);
  if (!b) {
    b = { tokens: capacity, lastRefill: Date.now() };
    buckets.set(key, b);
  }
  refill(b, capacity);
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

/** Sweep old buckets every 5 minutes to prevent unbounded growth. */
setInterval(() => {
  const cutoff = Date.now() - 5 * 60 * 1000;
  for (const [k, b] of buckets) {
    if (b.lastRefill < cutoff) buckets.delete(k);
  }
}, 5 * 60 * 1000).unref?.();

export interface RateLimitOpts {
  ip?: string;
  userId?: string;
  ipLimit?: number;
  keyLimit?: number;
}

export function rateLimit(opts: RateLimitOpts): void {
  const ipLimit = opts.ipLimit ?? IP_LIMIT;
  const keyLimit = opts.keyLimit ?? KEY_LIMIT;
  if (opts.ip && !consume(`ip:${opts.ip}`, ipLimit)) {
    throw new RateLimitError(`IP rate limit exceeded (${ipLimit}/min)`);
  }
  if (opts.userId && !consume(`key:${opts.userId}`, keyLimit)) {
    throw new RateLimitError(`API rate limit exceeded (${keyLimit}/min)`);
  }
}
