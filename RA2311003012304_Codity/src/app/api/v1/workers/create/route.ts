/**
 * POST /api/v1/workers/create
 * Create a new worker with user-allocated resources (CPU, memory, concurrency).
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { ConflictError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';
import { z } from 'zod';

const createWorkerSchema = z.object({
  name: z.string().min(1).max(200),
  hostname: z.string().optional(),
  maxConcurrency: z.number().int().min(1).max(100).default(5),
  cpuUsage: z.number().min(0).max(100).default(0),
  memoryUsage: z.number().min(0).max(100).default(0),
  tags: z.array(z.string()).optional(),
  metadata: z.any().optional(),
});

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const body = await req.json();
    const data = createWorkerSchema.parse(body);

    const existing = await db.worker.findUnique({ where: { name: data.name } });
    if (existing) {
      throw new ConflictError(`Worker with name "${data.name}" already exists`);
    }

    const worker = await db.worker.create({
      data: {
        name: data.name,
        hostname: data.hostname || null,
        status: 'ONLINE',
        maxConcurrency: data.maxConcurrency,
        cpuUsage: data.cpuUsage,
        memoryUsage: data.memoryUsage,
        tags: data.tags?.join(',') || null,
        metadata: JSON.stringify(data.metadata || {}),
        lastHeartbeatAt: new Date(),
        registeredAt: new Date(),
      },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'WORKER_CREATED',
      resourceType: 'Worker',
      resourceId: worker.id,
      details: { name: worker.name, maxConcurrency: data.maxConcurrency, cpuUsage: data.cpuUsage, memoryUsage: data.memoryUsage },
    });

    await broadcast({
      event: 'worker.online',
      data: { id: worker.id, name: worker.name, organizationId: ctx.user.organizationId },
      namespace: 'workers',
      room: `org:${ctx.user.organizationId}`,
    });

    return created(worker);
  } catch (err) {
    return fail(err);
  }
}
