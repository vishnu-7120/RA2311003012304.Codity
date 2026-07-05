import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { db } from '@/lib/db';
import { analyzeNotifications, type NotificationAnalysisInput } from '@/lib/ai/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const orgId = ctx.user.organizationId!;

    const notifications = await db.notification.findMany({
      where: { organizationId: orgId, status: { not: 'ACKNOWLEDGED' } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const input: NotificationAnalysisInput = {
      notifications: notifications.map((n) => ({
        id: n.id,
        type: n.type,
        severity: n.severity,
        title: n.title,
        message: n.message,
        status: n.status,
        createdAt: n.createdAt.toISOString(),
        metadata: (() => { try { return n.metadata ? JSON.parse(typeof n.metadata === 'string' ? n.metadata : '{}') : null; } catch { return null; } })(),
      })),
    };

    const result = await analyzeNotifications(input);
    return ok({ ...result, generatedAt: new Date().toISOString(), totalNotifications: notifications.length });
  } catch (err) {
    return fail(err);
  }
}
