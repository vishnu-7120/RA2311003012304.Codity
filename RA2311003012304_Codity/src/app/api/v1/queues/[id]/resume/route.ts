/** POST /api/v1/queues/{id}/resume — resume queue processing */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError, ForbiddenError, ConflictError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const queue = await db.queue.findUnique({
      where: { id },
      include: { project: { include: { organization: { include: { members: { where: { userId: ctx.user.id } } } } } } },
    });
    if (!queue || queue.project.organization.members.length === 0) throw new NotFoundError('Queue', id);
    const role = queue.project.organization.members[0].role;
    if (role === 'VIEWER') throw new ForbiddenError('Viewers cannot resume queues');
    if (queue.status === 'ACTIVE') throw new ConflictError('Queue is already active');

    const updated = await db.queue.update({
      where: { id },
      data: { status: 'ACTIVE', updatedBy: ctx.user.id },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, queue.project.organizationId),
      action: 'QUEUE_RESUMED',
      resourceType: 'Queue',
      resourceId: id,
      details: { name: queue.name },
    });

    await broadcast({
      event: 'queue.resumed',
      data: { id, name: queue.name, organizationId: queue.project.organizationId },
      namespace: 'dashboard',
      room: `org:${queue.project.organizationId}`,
    });

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
