/**
 * GET  /api/v1/retry-policies  — list policies
 * POST /api/v1/retry-policies  — create policy
 */
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { ok, fail, created, paginate } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { validate, createRetryPolicySchema } from '@/lib/validation';
import { recordAudit, extractAuditContext } from '@/lib/audit/audit';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const ctx = await authenticate(req);
    const page = Number(req.nextUrl.searchParams.get('page') || 1);
    const pageSize = Math.min(Number(req.nextUrl.searchParams.get('pageSize') || 50), 100);
    const where = {};
    const [items, total] = await Promise.all([
      db.retryPolicy.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      db.retryPolicy.count({ where }),
    ]);
    return paginate(items, total, page, pageSize, ctx.correlationId);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req);
    const body = await req.json();
    const data = validate(createRetryPolicySchema, body);
    const policy = await db.retryPolicy.create({ data });
    await recordAudit({
      ...extractAuditContext(req, ctx.user.id, ctx.user.organizationId),
      action: 'RETRY_POLICY_CREATED',
      resourceType: 'RetryPolicy',
      resourceId: policy.id,
      details: data,
    });
    return created(policy);
  } catch (err) {
    return fail(err);
  }
}
