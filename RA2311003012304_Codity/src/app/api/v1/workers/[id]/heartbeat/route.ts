/**
 * POST /api/v1/workers/{id}/heartbeat
 * F-WORKER-02: Heartbeat mechanism with configurable intervals and stale detection.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate, heartbeatSchema } from '@/lib/validation';
import { NotFoundError } from '@/lib/errors';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const body = await req.json();
    const data = validate(heartbeatSchema, body);

    const worker = await db.worker.findUnique({ where: { id } });
    if (!worker) throw new NotFoundError('Worker', id);
    if (worker.status === 'OFFLINE') {
      // Auto-revive on heartbeat
      await db.worker.update({ where: { id }, data: { status: 'ONLINE' } });
      await broadcast({
        event: 'worker.online',
        data: { id: worker.id, name: worker.name, organizationId: ctx.user.organizationId, revived: true },
        namespace: 'workers',
        room: ctx.user.organizationId ? `org:${ctx.user.organizationId}` : undefined,
      });
    }

    const updated = await db.worker.update({
      where: { id },
      data: {
        lastHeartbeatAt: new Date(),
        currentLoad: data.currentLoad,
        cpuUsage: data.cpuUsage,
        memoryUsage: data.memoryUsage,
      },
    });

    // Broadcast heartbeat (rate-limited: every 5s)
    await broadcast({
      event: 'worker.heartbeat',
      data: {
        id: updated.id,
        name: updated.name,
        currentLoad: updated.currentLoad,
        maxConcurrency: updated.maxConcurrency,
        cpuUsage: updated.cpuUsage,
        memoryUsage: updated.memoryUsage,
        lastHeartbeatAt: updated.lastHeartbeatAt,
        organizationId: ctx.user.organizationId,
      },
      namespace: 'workers',
      room: ctx.user.organizationId ? `org:${ctx.user.organizationId}` : undefined,
    });

    return ok({ ok: true, timestamp: updated.lastHeartbeatAt });
  } catch (err) {
    return fail(err);
  }
}
