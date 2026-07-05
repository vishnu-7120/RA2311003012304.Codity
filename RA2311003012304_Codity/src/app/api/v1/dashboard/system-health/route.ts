/** GET /api/v1/dashboard/system-health */
import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { computeSystemHealth } from '@/lib/dashboard/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const health = await computeSystemHealth();
    return ok(health);
  } catch (err) {
    return fail(err);
  }
}
