import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { analyzeDlq, type DlqAnalysisInput } from '@/lib/ai/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const orgId = ctx.user.organizationId!;

    const queueIds = (await db.queue.findMany({
      where: { project: { organizationId: orgId } },
      select: { id: true },
    })).map((q) => q.id);

    const entries = await db.deadLetterQueue.findMany({
      where: { job: { queueId: { in: queueIds } } },
      orderBy: { failedAt: 'desc' },
      take: 50,
    });

    const input: DlqAnalysisInput = {
      totalEntries: entries.length,
      entries: entries.map((e) => ({
        id: e.id,
        jobId: e.jobId,
        errorMessage: e.errorMessage,
        stackTrace: e.stackTrace,
        attemptCount: e.attemptCount,
        status: e.status,
        failedAt: e.failedAt.toISOString(),
      })),
    };

    const analysis = await analyzeDlq(input);
    return ok({ analysis, generatedAt: new Date().toISOString(), totalEntries: entries.length });
  } catch (err) {
    return fail(err);
  }
}
