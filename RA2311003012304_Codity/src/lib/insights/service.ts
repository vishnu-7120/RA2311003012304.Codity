/**
 * AI Insights Engine.
 * F-AI: Today's summary, performance rankings, bottleneck detection, recommendations.
 * Per spec: All insights are calculated using SQL aggregation queries.
 * No external AI services required for the MVP.
 */
import { db } from '@/lib/db';
import type { InsightsSummary } from '@/types/flowforge';

export async function computeInsights(organizationId: string): Promise<InsightsSummary> {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const queueIds = (await db.queue.findMany({
    where: { project: { organizationId } },
    select: { id: true, name: true },
  }));

  if (queueIds.length === 0) {
    return {
      date: now.toISOString(),
      jobsProcessed: 0,
      successRate: 0,
      avgExecutionMs: 0,
      peakQueueDepth: 0,
      workerUptime: 100,
      retryRate: 0,
      dlqEntries: 0,
      recommendations: [{
        type: 'ONBOARDING',
        title: 'Create your first queue',
        description: 'You have no queues yet. Create one and start enqueuing jobs to see operational insights here.',
        priority: 'HIGH',
      }],
    };
  }

  const ids = queueIds.map((q) => q.id);

  const [
    jobsProcessed,
    failedToday,
    avgExecAgg,
    peakDepthAgg,
    dlqEntries,
    workersEver,
    workersOnlineNow,
    retriedJobs,
  ] = await Promise.all([
    db.job.count({ where: { queueId: { in: ids }, status: 'COMPLETED', completedAt: { gte: midnight } } }),
    db.job.count({ where: { queueId: { in: ids }, status: 'FAILED', completedAt: { gte: midnight } } }),
    db.jobExecution.aggregate({
      where: { job: { queueId: { in: ids } }, completedAt: { gte: midnight }, durationMs: { not: null } },
      _avg: { durationMs: true },
    }),
    db.queue.aggregate({ where: { id: { in: ids } }, _max: { peakQueueSize: true } }),
    db.deadLetterQueue.count({ where: { job: { queueId: { in: ids } }, failedAt: { gte: midnight } } }),
    db.worker.count(),
    db.worker.count({ where: { status: 'ONLINE' } }),
    db.job.count({ where: { queueId: { in: ids }, attemptCount: { gt: 1 }, createdAt: { gte: midnight } } }),
  ]);

  const totalToday = jobsProcessed + failedToday;
  const successRate = totalToday > 0 ? (jobsProcessed / totalToday) * 100 : 100;
  const retryRate = jobsProcessed > 0 ? (retriedJobs / jobsProcessed) * 100 : 0;
  const workerUptime = workersEver > 0 ? (workersOnlineNow / workersEver) * 100 : 0;

  // Top worker (most completions today)
  const topWorkerExec = await db.jobExecution.groupBy({
    by: ['workerId'],
    where: { job: { queueId: { in: ids } }, status: 'COMPLETED', completedAt: { gte: midnight } },
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
    take: 1,
  });
  let topWorker: InsightsSummary['topWorker'];
  if (topWorkerExec.length > 0 && topWorkerExec[0].workerId) {
    const w = await db.worker.findUnique({ where: { id: topWorkerExec[0].workerId } });
    if (w) {
      const failures = await db.jobExecution.count({
        where: { workerId: w.id, status: 'FAILED', completedAt: { gte: midnight } },
      });
      topWorker = {
        id: w.id,
        name: w.name,
        completions: topWorkerExec[0]._count.id,
        errorRate: topWorkerExec[0]._count.id > 0 ? (failures / (topWorkerExec[0]._count.id + failures)) * 100 : 0,
      };
    }
  }

  // Slowest queue (highest avg execution time today)
  const queueExecStats = await Promise.all(
    queueIds.map(async (q) => {
      const agg = await db.jobExecution.aggregate({
        where: { job: { queueId: q.id }, status: 'COMPLETED', completedAt: { gte: midnight }, durationMs: { not: null } },
        _avg: { durationMs: true },
      });
      return { id: q.id, name: q.name, avgMs: agg._avg.durationMs || 0 };
    }),
  );
  const slowestQueue = queueExecStats.filter((q) => q.avgMs > 0).sort((a, b) => b.avgMs - a.avgMs)[0];
  const fastestQueue = queueExecStats.filter((q) => q.avgMs > 0).sort((a, b) => a.avgMs - b.avgMs)[0];

  // Most failed queue (highest failure rate today, min 10 jobs)
  const queueFailureStats = await Promise.all(
    queueIds.map(async (q) => {
      const [completed, failed] = await Promise.all([
        db.job.count({ where: { queueId: q.id, status: 'COMPLETED', completedAt: { gte: midnight } } }),
        db.job.count({ where: { queueId: q.id, status: 'FAILED', completedAt: { gte: midnight } } }),
      ]);
      const total = completed + failed;
      return { id: q.id, name: q.name, failureRate: total >= 10 ? (failed / total) * 100 : 0, total };
    }),
  );
  const mostFailedQueue = queueFailureStats.filter((q) => q.total >= 10).sort((a, b) => b.failureRate - a.failureRate)[0];

  // Busiest queue (most throughput today)
  const queueThroughput = await Promise.all(
    queueIds.map(async (q) => ({
      id: q.id,
      name: q.name,
      throughput: await db.job.count({
        where: { queueId: q.id, status: 'COMPLETED', completedAt: { gte: midnight } },
      }),
    })),
  );
  const busiestQueue = queueThroughput.sort((a, b) => b.throughput - a.throughput)[0];

  // Recommendations
  const recommendations: InsightsSummary['recommendations'] = [];

  if (workersOnlineNow === 0) {
    recommendations.push({
      type: 'SCALE_WORKERS',
      title: 'No online workers',
      description: 'No workers are currently online. Spawn workers to process queued jobs.',
      priority: 'HIGH',
    });
  }

  const totalDepth = await db.job.count({ where: { queueId: { in: ids }, status: 'QUEUED' } });
  if (totalDepth > 1000 && workersOnlineNow > 0) {
    recommendations.push({
      type: 'SCALE_WORKERS',
      title: 'Scale workers',
      description: `Queue backlog of ${totalDepth} jobs. Consider spawning more workers.`,
      priority: 'MEDIUM',
    });
  }

  if (dlqEntries > 100) {
    recommendations.push({
      type: 'REVIEW_DLQ',
      title: 'Review Dead Letter Queue',
      description: `${dlqEntries} DLQ entries today. Investigate error patterns.`,
      priority: 'HIGH',
    });
  }

  if (retryRate > 50) {
    recommendations.push({
      type: 'UPDATE_RETRY_POLICY',
      title: 'High retry rate',
      description: `${Math.round(retryRate)}% of jobs required retries. Review retry policies or fix root cause.`,
      priority: 'MEDIUM',
    });
  }

  if (successRate < 80 && totalToday > 10) {
    recommendations.push({
      type: 'INVESTIGATE_FAILURES',
      title: 'Low success rate',
      description: `Success rate is ${Math.round(successRate)}%. Investigate failing jobs.`,
      priority: 'HIGH',
    });
  }

  if (slowestQueue && slowestQueue.avgMs > 30000) {
    recommendations.push({
      type: 'OPTIMIZE_JOB',
      title: `Optimize jobs on "${slowestQueue.name}"`,
      description: `Average execution time is ${Math.round(slowestQueue.avgMs / 1000)}s. Consider optimizing job logic or splitting work.`,
      priority: 'MEDIUM',
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      type: 'HEALTHY',
      title: 'System operating normally',
      description: 'All key metrics are within healthy ranges. No action required.',
      priority: 'LOW',
    });
  }

  return {
    date: now.toISOString(),
    jobsProcessed,
    successRate: Math.round(successRate * 100) / 100,
    avgExecutionMs: Math.round(avgExecAgg._avg.durationMs || 0),
    peakQueueDepth: peakDepthAgg._max.peakQueueSize || 0,
    workerUptime: Math.round(workerUptime * 100) / 100,
    retryRate: Math.round(retryRate * 100) / 100,
    dlqEntries,
    topWorker,
    slowestQueue: slowestQueue ? { id: slowestQueue.id, name: slowestQueue.name, avgExecutionMs: Math.round(slowestQueue.avgMs) } : undefined,
    mostFailedQueue: mostFailedQueue ? { id: mostFailedQueue.id, name: mostFailedQueue.name, failureRate: Math.round(mostFailedQueue.failureRate * 100) / 100 } : undefined,
    fastestQueue: fastestQueue ? { id: fastestQueue.id, name: fastestQueue.name, avgWaitMs: Math.round(fastestQueue.avgMs) } : undefined,
    busiestQueue: busiestQueue && busiestQueue.throughput > 0 ? { id: busiestQueue.id, name: busiestQueue.name, throughput: busiestQueue.throughput } : undefined,
    recommendations,
  };
}
