/** GET /api/v1/queues/{id}/metrics — real-time queue metrics */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';
import { computeQueueMetrics, updatePeakQueueSize } from '@/lib/queue/metrics';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const queue = await db.queue.findUnique({
      where: { id },
      include: { project: { include: { organization: { include: { members: { where: { userId: ctx.user.id } } } } } } },
    });
    if (!queue || queue.project.organization.members.length === 0) throw new NotFoundError('Queue', id);

    const metrics = await computeQueueMetrics(id);
    await updatePeakQueueSize(id, metrics.depth);

    return ok({ queue: { id: queue.id, name: queue.name, status: queue.status }, metrics });
  } catch (err) {
    return fail(err);
  }
}
