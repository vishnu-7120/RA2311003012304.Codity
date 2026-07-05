/**
 * Instrumentation hook — runs once when Next.js server starts.
 * Starts the in-process worker pool, stale-worker monitor, and scheduler.
 *
 * In dev mode (ENABLE_BACKGROUND_TASKS=1) all background services start
 * automatically and share the server's process lifetime. This eliminates
 * the need for separate worker processes which the sandbox may kill.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.ENABLE_BACKGROUND_TASKS === '1') {
    const { startWorkerMonitor } = await import('@/lib/worker/monitor');
    const { startScheduler } = await import('@/lib/scheduler/service');
    const { startInProcessWorkers } = await import('@/lib/worker/in-process');
    startWorkerMonitor();
    startScheduler();
    // Start in-process workers asynchronously (don't block server startup).
    startInProcessWorkers().catch((e) => {
      console.error('[flowforge] Failed to start in-process workers:', e);
    });
    // eslint-disable-next-line no-console
    console.log('[flowforge] Background tasks started (worker monitor, scheduler, in-process workers)');
  }
}
