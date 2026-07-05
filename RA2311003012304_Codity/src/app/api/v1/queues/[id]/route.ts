/**
 * GET    /api/v1/queues/{id}  — get queue
 * PATCH  /api/v1/queues/{id}  — update queue
 * DELETE /api/v1/queues/{id}  — delete queue
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, noContent } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { validate, updateQueueSchema } from '@/lib/validation';
import { NotFoundError, ForbiddenError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

async function loadQueueForUser(queueId: string, userId: string) {
  const queue = await db.queue.findUnique({
    where: { id: queueId },
    include: { project: { include: { organization: { include: { members: { where: { userId } } } } } } },
  });
  if (!queue) throw new NotFoundError('Queue', queueId);
  if (queue.project.organization.members.length === 0) throw new NotFoundError('Queue', queueId);
  return {
    queue,
    role: queue.project.organization.members[0].role as 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER',
    orgId: queue.project.organizationId,
  };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const { queue } = await loadQueueForUser(id, ctx.user.id);
    authorize(ctx, 'queue', 'read');
    return ok(queue);
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const { queue, role, orgId } = await loadQueueForUser(id, ctx.user.id);
    if (role === 'VIEWER') throw new ForbiddenError('Viewers cannot update queues');
    authorize(ctx, 'queue', 'update');

    const body = await req.json();
    const data = validate(updateQueueSchema, body);

    const updated = await db.queue.update({
      where: { id: queue.id },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.priority !== undefined && { priority: data.priority }),
        ...(data.concurrency !== undefined && { concurrency: data.concurrency }),
        ...(data.timeoutSeconds !== undefined && { timeoutSeconds: data.timeoutSeconds }),
        ...(data.retryPolicyId !== undefined && { retryPolicyId: data.retryPolicyId || null }),
        ...(data.maxRetries !== undefined && { maxRetries: data.maxRetries }),
        ...(data.deadLetterEnabled !== undefined && { deadLetterEnabled: data.deadLetterEnabled }),
        ...(data.rateLimitPerMinute !== undefined && { rateLimitPerMinute: data.rateLimitPerMinute }),
        ...(data.alertThresholdDepth !== undefined && { alertThresholdDepth: data.alertThresholdDepth }),
        ...(data.alertThresholdErrorRate !== undefined && { alertThresholdErrorRate: data.alertThresholdErrorRate }),
        updatedBy: ctx.user.id,
      },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, orgId),
      action: 'QUEUE_UPDATED',
      resourceType: 'Queue',
      resourceId: id,
      details: data,
    });

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const { queue, role, orgId } = await loadQueueForUser(id, ctx.user.id);
    if (role === 'VIEWER' || role === 'MEMBER') {
      throw new ForbiddenError('Only admins and owners can delete queues');
    }
    authorize(ctx, 'queue', 'delete');

    await db.queue.delete({ where: { id: queue.id } });
    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, orgId),
      action: 'QUEUE_DELETED',
      resourceType: 'Queue',
      resourceId: id,
    });
    return noContent();
  } catch (err) {
    return fail(err);
  }
}
