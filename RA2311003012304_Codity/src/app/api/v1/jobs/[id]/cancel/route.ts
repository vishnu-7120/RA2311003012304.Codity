/** POST /api/v1/jobs/{id}/cancel — cancel a pending job */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate, authorize } from '@/lib/auth/middleware';
import { cancelJob } from '@/lib/job/service';
import { NotFoundError } from '@/lib/errors';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    authorize(ctx, 'job', 'execute');
    const { id } = await params;

    // Verify ownership
    const job = await db.job.findUnique({
      where: { id },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
    });
    if (!job) throw new NotFoundError('Job', id);
    if (job.queue.project.organizationId !== ctx.user.organizationId) {
      throw new NotFoundError('Job', id);
    }

    const updated = await cancelJob(id, ctx.user.id, ctx.user.organizationId!);
    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
