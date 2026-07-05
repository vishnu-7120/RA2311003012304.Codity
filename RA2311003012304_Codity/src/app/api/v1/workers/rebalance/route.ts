/**
 * POST /api/v1/workers/rebalance
 * Redistribute workload across all ONLINE workers.
 * Releases unclaimed jobs from overloaded workers and leaves them for other workers to claim.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });

    const onlineWorkers = await db.worker.findMany({
      where: { status: 'ONLINE' },
      select: { id: true, name: true, currentLoad: true, maxConcurrency: true },
    });

    if (onlineWorkers.length === 0) {
      return ok({ message: 'No online workers to rebalance', releasedJobs: 0 });
    }

    const totalCapacity = onlineWorkers.reduce((sum, w) => sum + w.maxConcurrency, 0);
    const totalLoad = onlineWorkers.reduce((sum, w) => sum + w.currentLoad, 0);

    if (totalLoad === 0) {
      return ok({ message: 'No load to rebalance', releasedJobs: 0 });
    }

    const fairSharePerWorker = Math.floor(totalLoad / onlineWorkers.length);
    let releasedCount = 0;

    for (const worker of onlineWorkers) {
      if (worker.currentLoad > fairSharePerWorker + 1) {
        const excess = worker.currentLoad - fairSharePerWorker;
        const claimedJobs = await db.job.findMany({
          where: { claimedBy: worker.id, status: { in: ['CLAIMED', 'RUNNING'] } },
          select: { id: true },
          take: excess,
        });

        if (claimedJobs.length > 0) {
          const jobIds = claimedJobs.map((j) => j.id);
          await db.job.updateMany({
            where: { id: { in: jobIds } },
            data: { claimedBy: null, claimedAt: null, status: 'QUEUED' },
          });
          releasedCount += jobIds.length;
        }

        await db.worker.update({
          where: { id: worker.id },
          data: { currentLoad: Math.max(0, worker.currentLoad - claimedJobs.length) },
        });
      }
    }

    await broadcast({
      event: 'workers.rebalanced',
      data: { organizationId: ctx.user.organizationId, releasedJobs: releasedCount },
      namespace: 'workers',
      room: `org:${ctx.user.organizationId}`,
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'WORKERS_REBALANCED',
      resourceType: 'Worker',
      resourceId: '',
      details: { onlineWorkers: onlineWorkers.length, totalLoad, releasedJobs: releasedCount },
    });

    return ok({ message: `Rebalanced ${releasedCount} jobs across ${onlineWorkers.length} workers`, releasedJobs: releasedCount });
  } catch (err) {
    return fail(err);
  }
}
