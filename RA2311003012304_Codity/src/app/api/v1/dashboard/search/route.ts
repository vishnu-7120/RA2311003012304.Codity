/**
 * GET /api/v1/dashboard/search — global search across jobs, workers, queues, projects
 * F-DASH-08: Global Search.
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const q = (req.nextUrl.searchParams.get('q') || '').trim();
    const limit = Math.min(Number(req.nextUrl.searchParams.get('limit') || 10), 50);
    if (!q || q.length < 1) return ok({ jobs: [], workers: [], queues: [], projects: [] });

    const queueIds = (await db.queue.findMany({
      where: { project: { organizationId: ctx.user.organizationId } },
      select: { id: true },
    })).map((q) => q.id);

    const [jobs, workers, queues, projects] = await Promise.all([
      db.job.findMany({
        where: {
          queueId: { in: queueIds },
          OR: [
            { id: { contains: q } },
            { errorMessage: { contains: q } },
            { payload: { contains: q } },
          ],
        },
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { queue: { select: { name: true } } },
      }),
      db.worker.findMany({
        where: {
          OR: [
            { name: { contains: q } },
            { hostname: { contains: q } },
          ],
        },
        take: limit,
      }),
      db.queue.findMany({
        where: {
          id: { in: queueIds },
          name: { contains: q },
        },
        take: limit,
        include: { project: { select: { name: true } } },
      }),
      db.project.findMany({
        where: {
          organizationId: ctx.user.organizationId,
          OR: [
            { name: { contains: q } },
            { slug: { contains: q } },
          ],
        },
        take: limit,
      }),
    ]);

    return ok({
      jobs: jobs.map((j) => ({ id: j.id, type: j.type, status: j.status, queueName: j.queue.name, createdAt: j.createdAt })),
      workers: workers.map((w) => ({ id: w.id, name: w.name, hostname: w.hostname, status: w.status })),
      queues: queues.map((q) => ({ id: q.id, name: q.name, status: q.status, projectName: q.project.name })),
      projects: projects.map((p) => ({ id: p.id, name: p.name, slug: p.slug, status: p.status })),
    });
  } catch (err) {
    return fail(err);
  }
}
