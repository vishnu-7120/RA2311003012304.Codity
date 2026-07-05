/**
 * PATCH /api/v1/jobs/{id}/status — worker updates job status (RUNNING, COMPLETED, FAILED).
 * Optional `workerId` identifies the executing worker.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate, updateJobStatusSchema } from '@/lib/validation';
import { NotFoundError, ConflictError } from '@/lib/errors';
import { startJobExecution, completeJob, failJob } from '@/lib/job/service';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const body = await req.json();
    const data = validate(updateJobStatusSchema, body);

    const job = await db.job.findUnique({
      where: { id },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
    });
    if (!job) throw new NotFoundError('Job', id);
    const organizationId = job.queue.project.organizationId;

    switch (data.status) {
      case 'RUNNING': {
        if (!data.workerId) throw new Error('workerId required to start job');
        const { executionId } = await startJobExecution(id, data.workerId, organizationId);
        return ok({ status: 'RUNNING', executionId });
      }
      case 'COMPLETED': {
        if (!data.workerId) throw new Error('workerId required to complete job');
        const updated = await completeJob(id, data.workerId, organizationId, data.result);
        return ok(updated);
      }
      case 'FAILED': {
        if (!data.workerId) throw new Error('workerId required to fail job');
        const result = await failJob(id, data.workerId, organizationId, data.errorMessage || 'Unknown error', data.stackTrace);
        return ok(result);
      }
      case 'CANCELLED': {
        const updated = await db.job.update({
          where: { id },
          data: { status: 'CANCELLED', version: { increment: 1 }, updatedBy: ctx.user.id },
        });
        return ok(updated);
      }
      default:
        throw new ConflictError(`Status ${data.status} not supported via this endpoint`);
    }
  } catch (err) {
    return fail(err);
  }
}
