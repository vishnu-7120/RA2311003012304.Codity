/**
 * GET  /api/v1/jobs   — list jobs (filter by queueId, status, type, search)
 * POST /api/v1/jobs   — enqueue job
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created, paginate } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, enqueueJobSchema } from '@/lib/validation';
import { NotFoundError } from '@/lib/errors';
import { enqueueJob } from '@/lib/job/service';
import { generateCorrelationId } from '@/lib/auth/jwt';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'job', 'read');

    const sp = req.nextUrl.searchParams;
    const page = Number(sp.get('page') || 1);
    const pageSize = Math.min(Number(sp.get('pageSize') || 50), 100);
    const queueId = sp.get('queueId');
    const status = sp.get('status');
    const type = sp.get('type');
    const search = sp.get('search');
    const sortBy = sp.get('sortBy') || 'createdAt';
    const sortOrder = (sp.get('sortOrder') || 'desc') as 'asc' | 'desc';

    const where: Record<string, unknown> = {
      queue: { project: { organizationId: ctx.user.organizationId } },
    };
    if (queueId) where.queueId = queueId;
    if (status) where.status = status;
    if (type) where.type = type;
    if (search) {
      where.OR = [
        { id: { contains: search } },
        { errorMessage: { contains: search } },
        { payload: { contains: search } },
      ];
    }

    const [items, total] = await Promise.all([
      db.job.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { queue: { select: { id: true, name: true } } },
      }),
      db.job.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'job', 'create');

    const body = await req.json();
    const data = validate(enqueueJobSchema, body);

    // Verify queue belongs to user's organization
    const queue = await db.queue.findUnique({
      where: { id: data.queueId },
      include: { project: { select: { organizationId: true } } },
    });
    if (!queue) throw new NotFoundError('Queue', data.queueId);
    if (queue.project.organizationId !== ctx.user.organizationId) {
      throw new NotFoundError('Queue', data.queueId);
    }

    const job = await enqueueJob({
      queueId: data.queueId,
      type: data.type,
      priority: data.priority,
      payload: data.payload,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : undefined,
      cronExpression: data.cronExpression,
      maxAttempts: data.maxAttempts,
      correlationId: data.correlationId || ctx.correlationId || generateCorrelationId(),
      actorId: ctx.user.id,
      organizationId: ctx.user.organizationId!,
    });

    return created(job);
  } catch (err) {
    return fail(err);
  }
}
