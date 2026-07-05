/**
 * Queue metrics calculator (per spec: Queue Architecture section).
 * Computes depth, saturation, throughput, latency, wait times, error rate.
 *
 * NFR-P04: Dashboard data refresh < 3 seconds for real-time metrics.
 * Calculations are bounded O(jobs) over a small time window.
 */
import { db } from '@/lib/db';
import type { QueueMetrics } from '@/types/flowforge';

export async function computeQueueMetrics(queueId: string): Promise<QueueMetrics> {
  const now = new Date();
  const oneMinuteAgo = new Date(now.getTime() - 60_000);
  const fiveMinutesAgo = new Date(now.getTime() - 5 * 60_000);
  const tenMinutesAgo = new Date(now.getTime() - 10 * 60_000);
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);

  // Depth = count of QUEUED jobs (and SCHEDULED that are due)
  const depth = await db.job.count({
    where: { queueId, status: 'QUEUED', scheduledAt: { lte: now } },
  });

  // Throughput = completed jobs in last minute
  const completedLastMin = await db.job.count({
    where: { queueId, status: 'COMPLETED', completedAt: { gte: oneMinuteAgo } },
  });

  // Latency = AVG(claimed_at - created_at) for last 30 min window
  const recentClaims = await db.job.findMany({
    where: { queueId, claimedAt: { gte: tenMinutesAgo }, status: { in: ['RUNNING', 'COMPLETED', 'FAILED'] } },
    select: { claimedAt: true, createdAt: true },
    take: 200,
  });
  const latencies = recentClaims.map((j) => (j.claimedAt!.getTime() - j.createdAt.getTime()));
  const latency = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;

  // Avg wait time
  const waitTimes = await db.job.findMany({
    where: { queueId, waitTimeMs: { not: null } },
    select: { waitTimeMs: true },
    take: 200,
    orderBy: { createdAt: 'desc' },
  });
  const avgWaitTime = waitTimes.length
    ? waitTimes.reduce((a, b) => a + (b.waitTimeMs || 0), 0) / waitTimes.length
    : 0;

  // Longest waiting job (oldest QUEUED)
  const oldestQueued = await db.job.findFirst({
    where: { queueId, status: 'QUEUED' },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true },
  });
  const longestWaitingMs = oldestQueued ? now.getTime() - oldestQueued.createdAt.getTime() : 0;

  // Jobs processed today
  const jobsProcessedToday = await db.job.count({
    where: { queueId, status: 'COMPLETED', completedAt: { gte: midnight } },
  });

  // Error rate (last 5 min)
  const [completed5m, failed5m] = await Promise.all([
    db.job.count({ where: { queueId, status: 'COMPLETED', completedAt: { gte: fiveMinutesAgo } } }),
    db.job.count({ where: { queueId, status: 'FAILED', completedAt: { gte: fiveMinutesAgo } } }),
  ]);
  const total5m = completed5m + failed5m;
  const errorRate = total5m > 0 ? (failed5m / total5m) * 100 : 0;

  // Saturation = depth / (workers * concurrency) * 100
  // Approximated: count of online workers tagged for this queue
  const queue = await db.queue.findUnique({
    where: { id: queueId },
    select: { concurrency: true, peakQueueSize: true },
  });
  const onlineWorkers = await db.worker.count({ where: { status: 'ONLINE' } });
  const processingCapacity = Math.max(1, onlineWorkers * (queue?.concurrency || 1));
  const saturation = (depth / processingCapacity) * 100;

  // Processing rate per worker
  const processingRate = onlineWorkers > 0 ? completedLastMin / onlineWorkers : 0;

  return {
    depth,
    saturation: Math.round(saturation * 100) / 100,
    throughput: completedLastMin,
    latency: Math.round(latency),
    avgWaitTime: Math.round(avgWaitTime),
    longestWaitingMs: Math.round(longestWaitingMs),
    peakQueueSize: queue?.peakQueueSize || 0,
    jobsProcessedToday,
    errorRate: Math.round(errorRate * 100) / 100,
    processingRate: Math.round(processingRate * 100) / 100,
  };
}

/** Update peak queue size if current depth exceeds it. */
export async function updatePeakQueueSize(queueId: string, depth: number): Promise<void> {
  const queue = await db.queue.findUnique({ where: { id: queueId }, select: { peakQueueSize: true } });
  if (queue && depth > queue.peakQueueSize) {
    await db.queue.update({ where: { id: queueId }, data: { peakQueueSize: depth } });
  }
}
