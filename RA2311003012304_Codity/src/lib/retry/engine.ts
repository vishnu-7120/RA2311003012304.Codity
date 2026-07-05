/**
 * Retry engine.
 *
 * Strategy: FIXED, LINEAR, EXPONENTIAL with optional jitter.
 *
 * Fixed:        delay = base_delay_ms
 * Linear:       delay = base_delay_ms + (linear_increment_ms * (attempt - 1))
 * Exponential:  delay = MIN(base_delay_ms * multiplier^(attempt-1), max_delay_ms)
 *
 * Jitter: ±25% randomization to prevent thundering herd.
 */
import type { RetryPolicy, RetryStrategy } from '@/types/flowforge';

export interface BackoffResult {
  delayMs: number;
  shouldRetry: boolean;
  remainingAttempts: number;
}

export function calculateBackoff(
  attempt: number,         // 1-based current attempt count
  policy: Pick<RetryPolicy, 'strategy' | 'maxRetries' | 'baseDelayMs' | 'maxDelayMs' | 'multiplier' | 'linearIncrementMs' | 'jitterEnabled'>,
): BackoffResult {
  const remaining = policy.maxRetries - (attempt - 1);
  if (remaining <= 0) {
    return { delayMs: 0, shouldRetry: false, remainingAttempts: 0 };
  }

  let delay: number;
  switch (policy.strategy as RetryStrategy) {
    case 'FIXED':
      delay = policy.baseDelayMs;
      break;
    case 'LINEAR':
      delay = policy.baseDelayMs + policy.linearIncrementMs * (attempt - 1);
      break;
    case 'EXPONENTIAL':
      delay = policy.baseDelayMs * Math.pow(policy.multiplier, attempt - 1);
      break;
    default:
      delay = policy.baseDelayMs;
  }

  delay = Math.min(delay, policy.maxDelayMs);

  // Jitter: ±25%
  if (policy.jitterEnabled) {
    const jitterRange = delay * 0.25;
    delay = delay - jitterRange + Math.random() * (jitterRange * 2);
    delay = Math.max(0, Math.round(delay));
  }

  return {
    delayMs: delay,
    shouldRetry: true,
    remainingAttempts: remaining,
  };
}

/** Determine if a job should be retried or routed to DLQ. */
export function evaluateRetry(
  attempt: number,
  policy: Pick<RetryPolicy, 'strategy' | 'maxRetries' | 'baseDelayMs' | 'maxDelayMs' | 'multiplier' | 'linearIncrementMs' | 'jitterEnabled'>,
): { retry: boolean; delayMs: number; reason: string } {
  if (attempt >= policy.maxRetries + 1) {
    return { retry: false, delayMs: 0, reason: 'max_retries_exceeded' };
  }
  const backoff = calculateBackoff(attempt, policy);
  return { retry: backoff.shouldRetry, delayMs: backoff.delayMs, reason: 'retry_scheduled' };
}
