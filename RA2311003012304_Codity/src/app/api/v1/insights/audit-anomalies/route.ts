import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { detectAuditAnomalies, type AuditAnomalyInput } from '@/lib/ai/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const orgId = ctx.user.organizationId!;
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const logs = await db.auditLog.findMany({
      where: { organizationId: orgId, createdAt: { gte: oneDayAgo } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { actor: { select: { email: true } } },
    });

    const input: AuditAnomalyInput = {
      logs: logs.map((l) => ({
        id: String(l.id),
        action: l.action,
        resourceType: l.resourceType,
        resourceId: l.resourceId,
        actorEmail: l.actor?.email || null,
        ipAddress: l.ipAddress,
        details: (() => { try { return l.details ? JSON.parse(typeof l.details === 'string' ? l.details : '{}') : null; } catch { return null; } })(),
        createdAt: l.createdAt.toISOString(),
      })),
    };

    const result = await detectAuditAnomalies(input);
    return ok({ ...result, generatedAt: new Date().toISOString(), totalLogsAnalyzed: logs.length });
  } catch (err) {
    return fail(err);
  }
}
