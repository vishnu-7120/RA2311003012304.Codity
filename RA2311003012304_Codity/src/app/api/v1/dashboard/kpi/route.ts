/** GET /api/v1/dashboard/kpi — mission control KPI cards */
import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { computeKpis } from '@/lib/dashboard/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const kpis = await computeKpis(ctx.user.organizationId!);
    return ok(kpis);
  } catch (err) {
    return fail(err);
  }
}
