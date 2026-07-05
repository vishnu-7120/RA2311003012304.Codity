/** DELETE /api/v1/queues/{id}/purge — purge queue contents (delete all queued jobs) */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError, ForbiddenError } from '@/lib/errors';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';

export const runtime = 'nodejs';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const queue = await db.queue.findUnique({
      where: { id },
      include: { project: { include: { organization: { include: { members: { where: { userId: ctx.user.id } } } } } } },
    });
    if (!queue || queue.project.organization.members.length === 0) throw new NotFoundError('Queue', id);
    const role = queue.project.organization.members[0].role;
    if (role === 'VIEWER' || role === 'MEMBER') {
      throw new ForbiddenError('Only admins and owners can purge queues');
    }

    // Delete queued jobs (in batches to avoid long transactions)
    let deletedCount = 0;
    const BATCH = 500;
    while (true) {
      const ids = await db.job.findMany({
        where: { queueId: id, status: 'QUEUED' },
        select: { id: true },
        take: BATCH,
      });
      if (ids.length === 0) break;
      await db.job.deleteMany({ where: { id: { in: ids.map((j) => j.id) } } });
      deletedCount += ids.length;
      if (ids.length < BATCH) break;
    }

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, queue.project.organizationId),
      action: 'QUEUE_PURGED',
      resourceType: 'Queue',
      resourceId: id,
      details: { name: queue.name, jobsDeleted: deletedCount },
    });

    await broadcast({
      event: 'queue.purged',
      data: { id, name: queue.name, jobsDeleted: deletedCount, organizationId: queue.project.organizationId },
      namespace: 'dashboard',
      room: `org:${queue.project.organizationId}`,
    });

    return ok({ id, jobsDeleted: deletedCount });
  } catch (err) {
    return fail(err);
  }
}
