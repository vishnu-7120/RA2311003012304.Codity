/**
 * Stale-worker monitor.
 * BR-014: Detect and handle worker failures gracefully within 90 seconds.
 *
 * Implementation: A singleton background task that runs every 60 seconds,
 * scans for workers whose last heartbeat exceeds the timeout (default 90s),
 * marks them OFFLINE, and reclaims their orphaned jobs.
 */
import { db } from '@/lib/db';
import { reclaimJobsFromWorker } from '@/lib/job/service';
import { broadcast } from '@/lib/ws/broadcast';
import { logger } from '@/lib/logger';

const HEARTBEAT_TIMEOUT_MS = 90_000;
const SCAN_INTERVAL_MS = 60_000;
const MAX_INACTIVE_BEFORE_OFFLINE = 3 * 30_000; // 3 missed heartbeats (90s)

let monitorRunning = false;
let monitorTimer: NodeJS.Timeout | null = null;

async function scanStaleWorkers(): Promise<void> {
  const cutoff = new Date(Date.now() - MAX_INACTIVE_BEFORE_OFFLINE);
  try {
    const stale = await db.worker.findMany({
      where: {
        status: 'ONLINE',
        lastHeartbeatAt: { lt: cutoff },
      },
      select: { id: true, name: true, lastHeartbeatAt: true },
    });

    for (const worker of stale) {
      try {
        const reclaimed = await reclaimJobsFromWorker(worker.id);
        await db.worker.update({
          where: { id: worker.id },
          data: { status: 'OFFLINE', currentLoad: 0 },
        });
        await broadcast({
          event: 'worker.offline',
          data: {
            id: worker.id,
            name: worker.name,
            reason: 'heartbeat_timeout',
            lastHeartbeatAt: worker.lastHeartbeatAt,
            reclaimedJobs: reclaimed,
          },
          namespace: 'workers',
        });
        logger.warn('Worker marked offline (heartbeat timeout)', {
          workerId: worker.id,
          name: worker.name,
          reclaimedJobs: reclaimed,
        }, 'worker_offline_timeout');
      } catch (err) {
        logger.error('Failed to mark worker offline', {
          workerId: worker.id,
          error: err instanceof Error ? err.message : String(err),
        }, 'worker_offline_failed');
      }
    }
  } catch (err) {
    logger.error('Stale worker scan failed', { error: err instanceof Error ? err.message : String(err) }, 'scan_failed');
  }
}

export function startWorkerMonitor(): void {
  if (monitorRunning) return;
  monitorRunning = true;
  logger.info('Worker monitor started', { intervalMs: SCAN_INTERVAL_MS, timeoutMs: HEARTBEAT_TIMEOUT_MS }, 'monitor_started');
  // Run immediately, then on interval
  scanStaleWorkers().catch(() => {});
  monitorTimer = setInterval(() => {
    scanStaleWorkers().catch(() => {});
  }, SCAN_INTERVAL_MS);
  monitorTimer.unref?.();
}

export function stopWorkerMonitor(): void {
  if (monitorTimer) {
    clearInterval(monitorTimer);
    monitorTimer = null;
  }
  monitorRunning = false;
}
