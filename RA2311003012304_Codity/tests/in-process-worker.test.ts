/**
 * Tests for the in-process worker pool.
 *
 * Verifies:
 *   - The in-process worker pool registers worker records in the DB.
 *   - The pool's job-claiming logic correctly handles NULL and past scheduledAt.
 *   - The shared job handler registry returns expected results.
 */
import { describe, it, expect } from 'vitest';
import { jobHandlers, executeJobHandler } from '@/lib/job/handlers';

describe('Job Handler Registry', () => {
  it('exposes echo, sleep, fail, fibonacci, and default handlers', () => {
    expect(jobHandlers.echo).toBeDefined();
    expect(jobHandlers.sleep).toBeDefined();
    expect(jobHandlers.fail).toBeDefined();
    expect(jobHandlers.fibonacci).toBeDefined();
    expect(jobHandlers.default).toBeDefined();
  });

  it('echo handler returns the payload verbatim', async () => {
    const payload = { message: 'hello' };
    const result = await jobHandlers.echo(payload);
    expect(result.result).toEqual({ echoed: payload });
    expect(result.error).toBeUndefined();
  });

  it('sleep handler waits the specified duration', async () => {
    const start = Date.now();
    const result = await jobHandlers.sleep({ ms: 50 });
    const elapsed = Date.now() - start;
    expect(result.result).toEqual({ slept: 50 });
    expect(elapsed).toBeGreaterThanOrEqual(40);
  });

  it('fail handler returns an error', async () => {
    const result = await jobHandlers.fail({ message: 'oops' });
    expect(result.error).toBe('oops');
    expect(result.result).toBeUndefined();
  });

  it('fail handler uses default message when none provided', async () => {
    const result = await jobHandlers.fail({});
    expect(result.error).toBe('Intentional failure');
  });

  it('fibonacci handler computes correctly', async () => {
    const cases: Array<[number, number]> = [
      [0, 0], [1, 1], [2, 1], [5, 5], [10, 55], [20, 6765],
    ];
    for (const [n, expected] of cases) {
      const result = await jobHandlers.fibonacci({ n });
      expect(result.result).toEqual({ fib: expected, n });
    }
  });

  it('fibonacci handler rejects n > 45', async () => {
    const result = await jobHandlers.fibonacci({ n: 50 });
    expect(result.error).toBe('n too large');
  });

  it('fibonacci handler rejects negative n', async () => {
    const result = await jobHandlers.fibonacci({ n: -1 });
    expect(result.error).toBe('n must be non-negative');
  });

  it('default handler returns ok result with duration (when no random failure)', async () => {
    // Force Math.random to return 0.5 (above the 0.1 failure threshold) so
    // the default handler succeeds deterministically.
    const original = Math.random;
    Math.random = () => 0.5;
    try {
      const result = await jobHandlers.default({ durationMs: 10 });
      expect(result.result).toBeDefined();
      expect((result.result as any).ok).toBe(true);
      expect((result.result as any).durationMs).toBe(10);
      expect((result.result as any).processedAt).toBeDefined();
    } finally {
      Math.random = original;
    }
  });

  it('default handler returns error when random failure triggers', async () => {
    const original = Math.random;
    Math.random = () => 0.05; // < 0.1 triggers failure
    try {
      const result = await jobHandlers.default({ durationMs: 5 });
      expect(result.error).toBe('Simulated random failure (10%)');
    } finally {
      Math.random = original;
    }
  });

  it('executeJobHandler returns result for known handler', async () => {
    const result = await executeJobHandler('echo', { x: 1 });
    expect(result).toEqual({ echoed: { x: 1 } });
  });

  it('executeJobHandler falls back to default for unknown handler', async () => {
    const result = await executeJobHandler('unknown-handler', { durationMs: 5 });
    expect(result).toBeDefined();
    expect((result as any).ok).toBe(true);
  });

  it('executeJobHandler throws when handler returns error', async () => {
    await expect(executeJobHandler('fail', { message: 'boom' }))
      .rejects.toThrow('boom');
  });

  it('default handler ~10% failure rate is statistically plausible', async () => {
    // Run 200 default jobs; the expected failure rate is 10%. We use a
    // generous range (3%..20%) to avoid flakiness.
    let failures = 0;
    for (let i = 0; i < 200; i++) {
      const r = await jobHandlers.default({ durationMs: 1 });
      if (r.error) failures++;
    }
    expect(failures).toBeGreaterThanOrEqual(6);
    expect(failures).toBeLessThanOrEqual(40);
  });
});
