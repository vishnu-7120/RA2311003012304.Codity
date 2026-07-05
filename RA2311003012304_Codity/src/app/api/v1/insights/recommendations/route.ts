/** GET /api/v1/insights/recommendations */
import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { computeInsights } from '@/lib/insights/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const insights = await computeInsights(ctx.user.organizationId!);
    return ok({ recommendations: insights.recommendations, date: insights.date });
  } catch (err) {
    return fail(err);
  }
}
