/**
 * POST /api/v1/workers/{id}/shutdown
 * F-WORKER-05: Graceful shutdown with in-flight job handling and reclaim.
 * Worker stops claiming new jobs but continues executing in-flight jobs.
 * After grace period, remaining claimed jobs are released back to the queue.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate } from '@/lib/validation';
import { NotFoundError } from '@/lib/errors';
import { reclaimJobsFromWorker } from '@/lib/job/service';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const graceful = body?.graceful !== false;
    const gracePeriodMs = Math.min(Number(body?.gracePeriodMs || 30000), 120000);

    const worker = await db.worker.findUnique({ where: { id } });
    if (!worker) throw new NotFoundError('Worker', id);

    // Transition to SHUTTING_DOWN
    await db.worker.update({ where: { id }, data: { status: 'SHUTTING_DOWN' } });

    await broadcast({
      event: 'worker.shutting_down',
      data: { id: worker.id, name: worker.name, organizationId: ctx.user.organizationId },
      namespace: 'workers',
      room: ctx.user.organizationId ? `org:${ctx.user.organizationId}` : undefined,
    });

    if (graceful) {
      // Wait for grace period, then reclaim any remaining jobs
      setTimeout(async () => {
        try {
          const reclaimed = await reclaimJobsFromWorker(id);
          await db.worker.update({ where: { id }, data: { status: 'OFFLINE', currentLoad: 0 } });
          await broadcast({
            event: 'worker.offline',
            data: { id, name: worker.name, organizationId: ctx.user.organizationId, reclaimed },
            namespace: 'workers',
            room: ctx.user.organizationId ? `org:${ctx.user.organizationId}` : undefined,
          });
          logger.info('Worker graceful shutdown complete', { workerId: id, reclaimed }, 'worker_shutdown');
        } catch (err) {
          logger.error('Worker shutdown reclaim failed', { workerId: id, error: err instanceof Error ? err.message : String(err) }, 'worker_shutdown_failed');
        }
      }, gracePeriodMs);
    } else {
      // Immediate shutdown — reclaim right away
      const reclaimed = await reclaimJobsFromWorker(id);
      await db.worker.update({ where: { id }, data: { status: 'OFFLINE', currentLoad: 0 } });
      await broadcast({
        event: 'worker.offline',
        data: { id, name: worker.name, organizationId: ctx.user.organizationId, reclaimed },
        namespace: 'workers',
        room: ctx.user.organizationId ? `org:${ctx.user.organizationId}` : undefined,
      });
    }

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'WORKER_SHUTDOWN',
      resourceType: 'Worker',
      resourceId: id,
      details: { graceful, gracePeriodMs },
    });

    return ok({ id, status: 'SHUTTING_DOWN', graceful, gracePeriodMs });
  } catch (err) {
    return fail(err);
  }
}
