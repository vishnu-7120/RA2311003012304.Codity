/** GET /api/v1/retry-policies/{id} — get policy */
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
    const policy = await db.retryPolicy.findUnique({ where: { id } });
    if (!policy) throw new NotFoundError('RetryPolicy', id);
    return ok(policy);
  } catch (err) {
    return fail(err);
  }
}
