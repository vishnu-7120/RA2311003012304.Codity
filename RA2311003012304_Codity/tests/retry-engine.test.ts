/**
 * Unit tests for the retry engine — pure functions, no DB.
 * Covers FIXED, LINEAR, EXPONENTIAL strategies with and without jitter,
 * plus the evaluateRetry decision boundary.
 */
import { describe, it, expect } from 'vitest';
import { calculateBackoff, evaluateRetry } from '@/lib/retry/engine';

const basePolicy = {
  strategy: 'EXPONENTIAL' as const,
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 60_000,
  multiplier: 2.0,
  linearIncrementMs: 1000,
  jitterEnabled: false,
};

describe('calculateBackoff', () => {
  it('FIXED strategy returns constant delay', () => {
    const p = { ...basePolicy, strategy: 'FIXED' as const };
    expect(calculateBackoff(1, p).delayMs).toBe(1000);
    expect(calculateBackoff(2, p).delayMs).toBe(1000);
    expect(calculateBackoff(3, p).delayMs).toBe(1000);
  });

  it('LINEAR strategy increases linearly', () => {
    const p = { ...basePolicy, strategy: 'LINEAR' as const, linearIncrementMs: 1000 };
    expect(calculateBackoff(1, p).delayMs).toBe(1000);
    expect(calculateBackoff(2, p).delayMs).toBe(2000);
    expect(calculateBackoff(3, p).delayMs).toBe(3000);
  });

  it('EXPONENTIAL strategy doubles delay', () => {
    const p = { ...basePolicy, strategy: 'EXPONENTIAL' as const, multiplier: 2.0, maxRetries: 10 };
    expect(calculateBackoff(1, p).delayMs).toBe(1000);
    expect(calculateBackoff(2, p).delayMs).toBe(2000);
    expect(calculateBackoff(3, p).delayMs).toBe(4000);
    expect(calculateBackoff(4, p).delayMs).toBe(8000);
  });

  it('respects maxDelayMs cap', () => {
    const p = { ...basePolicy, strategy: 'EXPONENTIAL' as const, baseDelayMs: 1000, multiplier: 2.0, maxDelayMs: 5000, maxRetries: 10 };
    expect(calculateBackoff(1, p).delayMs).toBe(1000);
    expect(calculateBackoff(2, p).delayMs).toBe(2000);
    expect(calculateBackoff(3, p).delayMs).toBe(4000);
    expect(calculateBackoff(4, p).delayMs).toBe(5000); // capped
    expect(calculateBackoff(5, p).delayMs).toBe(5000); // still capped
  });

  it('returns shouldRetry=false when max retries exceeded', () => {
    expect(calculateBackoff(4, basePolicy).shouldRetry).toBe(false);
    expect(calculateBackoff(5, basePolicy).shouldRetry).toBe(false);
  });

  it('jitter adds ±25% randomness', () => {
    const p = { ...basePolicy, strategy: 'FIXED' as const, jitterEnabled: true };
    const delays = new Set<number>();
    for (let i = 0; i < 50; i++) {
      delays.add(calculateBackoff(1, p).delayMs);
    }
    // With jitter enabled, we should see multiple distinct values
    expect(delays.size).toBeGreaterThan(1);
    // All values should be within ±25% of 1000
    for (const d of delays) {
      expect(d).toBeGreaterThanOrEqual(750);
      expect(d).toBeLessThanOrEqual(1250);
    }
  });
});

describe('evaluateRetry', () => {
  it('retries when attempts < maxRetries', () => {
    const r = evaluateRetry(1, basePolicy);
    expect(r.retry).toBe(true);
    expect(r.delayMs).toBeGreaterThan(0);
    expect(r.reason).toBe('retry_scheduled');
  });

  it('does not retry when maxRetries exceeded', () => {
    const r = evaluateRetry(5, basePolicy); // maxRetries=3, attempt=5
    expect(r.retry).toBe(false);
    expect(r.reason).toBe('max_retries_exceeded');
  });

  it('does not retry at the boundary (attempt = maxRetries + 1)', () => {
    const r = evaluateRetry(4, basePolicy); // maxRetries=3, attempt=4 = maxRetries+1
    expect(r.retry).toBe(false);
  });

  it('retries with maxRetries=0 (no retries allowed)', () => {
    const p = { ...basePolicy, maxRetries: 0 };
    const r = evaluateRetry(1, p);
    expect(r.retry).toBe(false);
    expect(r.reason).toBe('max_retries_exceeded');
  });
});
