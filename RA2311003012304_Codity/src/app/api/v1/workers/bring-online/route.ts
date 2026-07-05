/**
 * POST /api/v1/workers/bring-online
 * Force-offline or SHUTTING_DOWN workers back to ONLINE status.
 * Accepts optional workerIds[] — if omitted, brings ALL non-ONLINE workers online.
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
    const body = await req.json().catch(() => ({}));
    const workerIds: string[] | undefined = body?.workerIds;

    const where = workerIds && workerIds.length > 0
      ? { id: { in: workerIds }, status: { in: ['OFFLINE', 'SHUTTING_DOWN'] } }
      : { status: { in: ['OFFLINE', 'SHUTTING_DOWN'] } };

    const targets = await db.worker.findMany({ where, select: { id: true, name: true, status: true } });

    if (targets.length === 0) {
      return ok({ broughtOnline: [], count: 0, message: 'No offline workers to bring online' });
    }

    const ids = targets.map((w) => w.id);
    await db.worker.updateMany({
      where: { id: { in: ids } },
      data: { status: 'ONLINE', currentLoad: 0, lastHeartbeatAt: new Date() },
    });

    await Promise.all(targets.map((w) =>
      broadcast({
        event: 'worker.online',
        data: { id: w.id, name: w.name, organizationId: ctx.user.organizationId, revived: true },
        namespace: 'workers',
        room: `org:${ctx.user.organizationId}`,
      }).catch(() => {}),
    ));

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'WORKERS_BROUGHT_ONLINE',
      resourceType: 'Worker',
      resourceId: ids.join(','),
      details: { workerIds: ids, names: targets.map((w) => w.name) },
    });

    return ok({
      broughtOnline: targets.map((w) => ({ id: w.id, name: w.name, previousStatus: w.status })),
      count: targets.length,
    });
  } catch (err) {
    return fail(err);
  }
}
