/** POST /api/v1/dlq/{id}/requeue — requeue a DLQ entry */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';
import { requeueFromDlq } from '@/lib/job/service';

export const runtime = 'nodejs';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const newPayload = body?.payload;

    // Verify the DLQ entry belongs to the user's org
    const dlq = await db.deadLetterQueue.findUnique({
      where: { id },
      include: { job: { include: { queue: { select: { project: { select: { organizationId: true } } } } } } },
    });
    if (!dlq) throw new NotFoundError('DLQ entry', id);
    if (dlq.job.queue.project.organizationId !== ctx.user.organizationId) {
      throw new NotFoundError('DLQ entry', id);
    }

    const job = await requeueFromDlq(id, ctx.user.id, ctx.user.organizationId!, newPayload);
    return ok(job);
  } catch (err) {
    return fail(err);
  }
}
