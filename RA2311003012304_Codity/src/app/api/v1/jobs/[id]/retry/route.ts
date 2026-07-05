/** POST /api/v1/jobs/{id}/retry — manually retry a failed job */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError, ConflictError } from '@/lib/errors';
import { broadcast } from '@/lib/ws/broadcast';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const { id } = await params;

    const job = await db.job.findUnique({
      where: { id },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
    });
    if (!job) throw new NotFoundError('Job', id);
    if (job.queue.project.organizationId !== ctx.user.organizationId) {
      throw new NotFoundError('Job', id);
    }
    if (job.status !== 'FAILED') {
      throw new ConflictError(`Cannot retry job in status ${job.status}`);
    }

    const updated = await db.job.update({
      where: { id },
      data: {
        status: 'QUEUED',
        scheduledAt: new Date(),
        attemptCount: 0,
        errorMessage: null,
        version: { increment: 1 },
        updatedBy: ctx.user.id,
      },
    });

    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'JOB_MANUAL_RETRY',
      resourceType: 'Job',
      resourceId: id,
    });

    await broadcast({
      event: 'job.requeued',
      data: { id, organizationId: ctx.user.organizationId, manual: true },
      namespace: 'jobs',
      room: `org:${ctx.user.organizationId}`,
    });

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
