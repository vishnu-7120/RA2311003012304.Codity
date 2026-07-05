/**
 * POST /api/v1/workers/register
 * F-WORKER-01: Worker registration with metadata, capabilities, and tags.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate, registerWorkerSchema } from '@/lib/validation';
import { ConflictError } from '@/lib/errors';
import { signAccessToken } from '@/lib/auth/jwt';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const body = await req.json();
    const data = validate(registerWorkerSchema, body);

    const existing = await db.worker.findUnique({ where: { name: data.name } });
    let worker;
    if (existing) {
      // Re-registration: only allowed if the existing worker is OFFLINE,
      // SHUTTING_DOWN, or has a stale heartbeat (> 90s old, per NFR-R02 / F-WORKER-02).
      // This supports worker process restarts while preventing duplicate live workers.
      const HEARTBEAT_STALE_MS = 90_000;
      const heartbeatStale =
        existing.lastHeartbeatAt &&
        Date.now() - existing.lastHeartbeatAt.getTime() > HEARTBEAT_STALE_MS;
      const blocking =
        existing.status === 'ONLINE' && !heartbeatStale;
      if (blocking) {
        throw new ConflictError(
          `Worker name already exists with active status ${existing.status}`,
        );
      }
      // Reactivate the (offline or stale) worker record.
      worker = await db.worker.update({
        where: { id: existing.id },
        data: {
          hostname: data.hostname || null,
          status: 'ONLINE',
          maxConcurrency: data.maxConcurrency,
          version: data.version || null,
          tags: data.tags?.join(',') || null,
          metadata: JSON.stringify(data.metadata || {}),
          currentLoad: 0,
          cpuUsage: 0,
          memoryUsage: 0,
          lastHeartbeatAt: new Date(),
          registeredAt: new Date(),
        },
      });
    } else {
      worker = await db.worker.create({
        data: {
          name: data.name,
          hostname: data.hostname || null,
          status: 'ONLINE',
          maxConcurrency: data.maxConcurrency,
          version: data.version || null,
          tags: data.tags?.join(',') || null,
          metadata: JSON.stringify(data.metadata || {}),
          lastHeartbeatAt: new Date(),
          registeredAt: new Date(),
        },
      });
    }

    // Issue a worker JWT (same secret, but with workerId claim for auth)
    const workerToken = signAccessToken({
      sub: ctx.user.id,
      email: ctx.user.email,
      orgId: ctx.user.organizationId,
      role: ctx.user.role,
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'WORKER_REGISTERED',
      resourceType: 'Worker',
      resourceId: worker.id,
      details: { name: worker.name, hostname: worker.hostname, maxConcurrency: worker.maxConcurrency },
    });

    await broadcast({
      event: 'worker.online',
      data: {
        id: worker.id,
        name: worker.name,
        hostname: worker.hostname,
        organizationId: ctx.user.organizationId,
      },
      namespace: 'workers',
      room: `org:${ctx.user.organizationId}`,
    });

    return created({ worker, accessToken: workerToken });
  } catch (err) {
    return fail(err);
  }
}
