/**
 * GET  /api/v1/queues  — list queues (optionally filtered by projectId)
 * POST /api/v1/queues  — create queue
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created, paginate } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, createQueueSchema } from '@/lib/validation';
import { NotFoundError, ConflictError, ForbiddenError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

async function verifyProjectMembership(projectId: string, userId: string) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: { organization: { include: { members: { where: { userId } } } } },
  });
  if (!project) throw new NotFoundError('Project', projectId);
  if (project.organization.members.length === 0) throw new NotFoundError('Project', projectId);
  return { project, role: project.organization.members[0].role as 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER', orgId: project.organizationId };
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'queue', 'read');

    const projectId = req.nextUrl.searchParams.get('projectId');
    const page = Number(req.nextUrl.searchParams.get('page') || 1);
    const pageSize = Math.min(Number(req.nextUrl.searchParams.get('pageSize') || 50), 100);

    // List queues in projects the user can access (via org membership)
    const where = projectId
      ? { projectId }
      : { project: { organizationId: ctx.user.organizationId } };
    const [items, total] = await Promise.all([
      db.queue.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.queue.count({ where }),
    ]);

    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'queue', 'create');

    const body = await req.json();
    const data = validate(createQueueSchema, body);
    const { role } = await verifyProjectMembership(data.projectId, ctx.user.id);
    if (role === 'VIEWER') throw new ForbiddenError('Viewers cannot create queues');

    const existing = await db.queue.findFirst({
      where: { projectId: data.projectId, name: data.name },
    });
    if (existing) throw new ConflictError('Queue name already exists in project');

    const queue = await db.queue.create({
      data: {
        projectId: data.projectId,
        name: data.name,
        priority: data.priority,
        concurrency: data.concurrency,
        timeoutSeconds: data.timeoutSeconds,
        retryPolicyId: data.retryPolicyId || null,
        maxRetries: data.maxRetries,
        deadLetterEnabled: data.deadLetterEnabled,
        rateLimitPerMinute: data.rateLimitPerMinute,
        alertThresholdDepth: data.alertThresholdDepth,
        alertThresholdErrorRate: data.alertThresholdErrorRate,
        createdBy: ctx.user.id,
        updatedBy: ctx.user.id,
      },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'QUEUE_CREATED',
      resourceType: 'Queue',
      resourceId: queue.id,
      details: { name: queue.name, projectId: data.projectId, priority: queue.priority },
    });

    await broadcast({
      event: 'queue.created',
      data: { id: queue.id, name: queue.name, projectId: data.projectId },
      namespace: 'dashboard',
      room: `org:${ctx.user.organizationId}`,
    });

    return created(queue);
  } catch (err) {
    return fail(err);
  }
}

