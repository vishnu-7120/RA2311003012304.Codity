/** GET /api/v1/workers/{id} — get worker details with execution history */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { NotFoundError } from '@/lib/errors';

export const runtime = 'nodejs';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await authenticate(req);
    const { id } = await params;
    const worker = await db.worker.findUnique({
      where: { id },
      include: {
        executions: {
          orderBy: { startedAt: 'desc' },
          take: 20,
          select: { id: true, jobId: true, status: true, startedAt: true, completedAt: true, durationMs: true },
        },
      },
    });
    if (!worker) throw new NotFoundError('Worker', id);
    return ok(worker);
  } catch (err) {
    return fail(err);
  }
}
