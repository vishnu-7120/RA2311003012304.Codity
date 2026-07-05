/**
 * POST /api/v1/jobs/claim — worker claims the next available job.
 * F-WORKER-03: Job claiming with optimistic locking.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate, claimJobSchema } from '@/lib/validation';
import { NotFoundError, ForbiddenError } from '@/lib/errors';
import { claimNextJob } from '@/lib/job/service';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    // Workers authenticate with their own JWT (issued at registration)
    const ctx = await authenticate(req);
    const body = await req.json();
    const data = validate(claimJobSchema, body);

    const worker = await db.worker.findUnique({ where: { id: data.workerId } });
    if (!worker) throw new NotFoundError('Worker', data.workerId);
    if (worker.status !== 'ONLINE') throw new ForbiddenError('Worker is not online');

    // Verify the worker is registered by the authenticated user (or has access)
    // For MVP, any authenticated user can claim on behalf of a registered worker.

    const job = await claimNextJob(data.workerId, data.queueIds);

    if (job) {
      await recordAudit({
        ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
        action: 'JOB_CLAIMED',
        resourceType: 'Job',
        resourceId: job.id,
        details: { workerId: data.workerId, queueId: job.queueId },
      });
    }

    return ok({ claimed: !!job, job });
  } catch (err) {
    return fail(err);
  }
}
