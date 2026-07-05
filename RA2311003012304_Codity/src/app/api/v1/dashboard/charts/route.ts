/** GET /api/v1/dashboard/charts — chart data for analytics */
import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { getChartData } from '@/lib/dashboard/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const hours = Math.min(Number(req.nextUrl.searchParams.get('hours') || 24), 168);
    const data = await getChartData(ctx.user.organizationId!, hours);
    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
