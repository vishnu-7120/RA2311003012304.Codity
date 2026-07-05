/** GET /api/v1/jobs/{id} — get job details with executions */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const { id } = await params;
    const job = await db.job.findUnique({
      where: { id },
      include: {
        queue: { select: { id: true, name: true, project: { select: { organizationId: true } } } },
        executions: { orderBy: { startedAt: 'desc' }, take: 50 },
      },
    });
    if (!job) throw new NotFoundError('Job', id);
    if (job.queue.project.organizationId !== ctx.user.organizationId) {
      throw new NotFoundError('Job', id);
    }
    return ok(job);
  } catch (err) {
    return fail(err);
  }
}
