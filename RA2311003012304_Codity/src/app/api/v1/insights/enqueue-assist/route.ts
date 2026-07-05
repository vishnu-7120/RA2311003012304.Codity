import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api';
import { authenticate } from '@/lib/auth/middleware';
import { generateEnqueueAssist, type EnqueueAssistInput } from '@/lib/ai/service';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ctx = await authenticate(req, { requireOrg: true });
    const body = await req.json() as { queueName: string; jobType: string; description: string };

    if (!body.description?.trim()) {
      return ok({ suggestedPayload: {}, suggestedPriority: 0, tips: ['Describe the job you want to create'] });
    }

    const input: EnqueueAssistInput = {
      queueName: body.queueName || 'default',
      jobType: body.jobType || 'IMMEDIATE',
      description: body.description,
    };

    const result = await generateEnqueueAssist(input);
    return ok({ ...result, generatedAt: new Date().toISOString() });
  } catch (err) {
    return fail(err);
  }
}
