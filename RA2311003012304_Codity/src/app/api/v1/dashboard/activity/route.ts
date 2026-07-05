/** GET /api/v1/dashboard/activity — live activity feed */
import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { getActivityFeed } from '@/lib/dashboard/service';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const limit = Math.min(Number(req.nextUrl.searchParams.get('limit') || 50), 200);
    const activity = await getActivityFeed(ctx.user.organizationId!, limit);
    return ok(activity);
  } catch (err) {
    return fail(err);
  }
}
