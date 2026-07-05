/**
 * Job handler registry — shared between the in-process worker and the
 * standalone worker.ts script. Each handler accepts a JSON payload and
 * returns either { result } or { error }, or throws on unexpected failure.
 *
 * Handlers shipped by default:
 *   - echo:     echoes the payload back
 *   - sleep:    sleeps for payload.ms (default 1000)
 *   - fail:     always fails — useful for testing retry / DLQ
 *   - fibonacci: computes the nth Fibonacci number (n <= 45)
 *   - default:  simulates a generic job with ~10% random failure
 */

export type JobHandlerResult = { result?: unknown; error?: string };
export type JobHandler = (payload: any) => Promise<JobHandlerResult>;

export const jobHandlers: Record<string, JobHandler> = {
  echo: async (p) => ({ result: { echoed: p } }),

  sleep: async (p) => {
    const ms = Number(p?.ms || 1000);
    await new Promise((r) => setTimeout(r, ms));
    return { result: { slept: ms } };
  },

  fail: async (p) => ({ error: p?.message || 'Intentional failure' }),

  fibonacci: async (p) => {
    // Use nullish coalescing so n=0 is honored (don't fall back to 10).
    const n = p?.n != null ? Number(p.n) : 10;
    if (n > 45) return { error: 'n too large' };
    if (n < 0) return { error: 'n must be non-negative' };
    let a = 0, b = 1;
    for (let i = 0; i < n; i++) { [a, b] = [b, a + b]; }
    return { result: { fib: a, n } };
  },

  default: async (p) => {
    const durationMs = Number(p?.durationMs || 500 + Math.random() * 2000);
    await new Promise((r) => setTimeout(r, durationMs));
    if (Math.random() < 0.1) return { error: 'Simulated random failure (10%)' };
    return { result: { ok: true, durationMs, processedAt: new Date().toISOString() } };
  },
};

export async function executeJobHandler(name: string, payload: any): Promise<unknown> {
  const handler = jobHandlers[name] || jobHandlers.default;
  const { result, error } = await handler(payload);
  if (error) throw new Error(error);
  return result;
}
