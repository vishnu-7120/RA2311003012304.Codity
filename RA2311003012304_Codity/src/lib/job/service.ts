/**
 * Job service — handles enqueue, status transitions, claiming, retry, DLQ.
 *
 * Concurrency model:
 *   - Job claim uses Prisma's atomic update with optimistic version check.
 *   - SKIP LOCKED semantics are approximated via conditional update (claim
 *     only if status == QUEUED).
 *   - For high-throughput production, a raw `SELECT FOR UPDATE SKIP LOCKED`
 *     would be used; SQLite does not support this, so we use the conditional
 *     UPDATE which provides equivalent atomicity.
 */
import { db } from '@/lib/db';
import { NotFoundError, ConflictError, StateTransitionError, ValidationError } from '@/lib/errors';
import { assertTransition } from './state-machine';
import { evaluateRetry } from '@/lib/retry/engine';
import { recordAudit } from '@/lib/audit/audit';
import { broadcast } from '@/lib/ws/broadcast';
import { logger } from '@/lib/logger';
import type { Job, JobType, JobStatus } from '@/types/flowforge';

export interface EnqueueInput {
  queueId: string;
  type: JobType;
  priority?: number;
  payload?: Record<string, unknown>;
  scheduledAt?: Date;
  cronExpression?: string;
  maxAttempts?: number;
  correlationId?: string;
  actorId: string;
  organizationId: string;
}

export async function enqueueJob(input: EnqueueInput): Promise<Job> {
  const queue = await db.queue.findUnique({
    where: { id: input.queueId },
    include: { project: { select: { organizationId: true } }, retryPolicy: true },
  });
  if (!queue) throw new NotFoundError('Queue', input.queueId);
  if (queue.status === 'PAUSED' && input.type === 'IMMEDIATE') {
    throw new ConflictError('Cannot enqueue immediate job to a paused queue');
  }

  // Determine initial status
  let status: JobStatus = 'QUEUED';
  if (input.type === 'SCHEDULED' || input.type === 'DELAYED') {
    status = input.scheduledAt && input.scheduledAt > new Date() ? 'SCHEDULED' : 'QUEUED';
  }
  if (input.type === 'RECURRING') {
    status = 'SCHEDULED';
  }

  const maxAttempts = input.maxAttempts ?? queue.maxRetries + 1;
  const job = await db.job.create({
    data: {
      queueId: input.queueId,
      type: input.type,
      status,
      priority: input.priority ?? queue.priority,
      payload: JSON.stringify(input.payload || {}),
      scheduledAt: input.scheduledAt,
      maxAttempts,
      attemptCount: 0,
      correlationId: input.correlationId,
      createdBy: input.actorId,
      updatedBy: input.actorId,
    },
  });

  await recordAudit({
    actorId: input.actorId,
    organizationId: input.organizationId,
    action: 'JOB_ENQUEUED',
    resourceType: 'Job',
    resourceId: job.id,
    details: { queueId: input.queueId, type: input.type, priority: job.priority, status },
    correlationId: input.correlationId,
  });

  await broadcast({
    event: 'job.created',
    data: { id: job.id, queueId: input.queueId, type: job.type, status: job.status, organizationId: input.organizationId },
    namespace: 'jobs',
    room: `org:${input.organizationId}`,
  });

  return job as unknown as Job;
}

export async function cancelJob(jobId: string, actorId: string, organizationId: string): Promise<Job> {
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job) throw new NotFoundError('Job', jobId);

  // Only DRAFT, QUEUED, SCHEDULED can be cancelled
  if (!['DRAFT', 'QUEUED', 'SCHEDULED'].includes(job.status)) {
    throw new ConflictError(`Cannot cancel job in status ${job.status}`);
  }
  assertTransition(job.status as JobStatus, 'CANCELLED');

  const updated = await db.job.update({
    where: { id: jobId },
    data: { status: 'CANCELLED', updatedBy: actorId },
  });

  await recordAudit({
    actorId, organizationId,
    action: 'JOB_CANCELLED',
    resourceType: 'Job',
    resourceId: jobId,
    details: { previousStatus: job.status },
  });

  await broadcast({
    event: 'job.status_changed',
    data: { id: jobId, status: 'CANCELLED', organizationId },
    namespace: 'jobs',
    room: `org:${organizationId}`,
  });

  return updated as unknown as Job;
}

/**
 * Atomically claim the next available job for a worker.
 * Implements priority-ordered, FIFO-within-priority claiming using a
 * conditional UPDATE (atomic check-and-set).
 *
 * NFR-P03: Job claim latency < 50ms under normal load.
 */
export async function claimNextJob(
  workerId: string,
  queueIds: string[] = [],
): Promise<Job | null> {
  // Find candidate jobs (status=QUEUED, scheduled_at IS NULL OR scheduled_at <= now)
  // ordered by priority DESC, scheduled_at ASC, created_at ASC (per spec section "Job Ordering Strategy").
  const now = new Date();
  const where = {
    status: 'QUEUED' as const,
    OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
    ...(queueIds.length > 0 ? { queueId: { in: queueIds } } : {}),
  };

  // Only claim from ACTIVE queues
  const candidate = await db.job.findFirst({
    where: {
      ...where,
      queue: { status: 'ACTIVE' },
    },
    orderBy: [
      { priority: 'desc' },
      { scheduledAt: 'asc' },
      { createdAt: 'asc' },
    ],
    select: { id: true, version: true },
  });

  if (!candidate) return null;

  // Atomic conditional update — only claim if version matches
  try {
    // Fetch createdAt first for wait time calculation
    const fullJob = await db.job.findUnique({
      where: { id: candidate.id },
      select: { id: true, version: true, createdAt: true },
    });
    if (!fullJob) return null;

    const updated = await db.job.updateMany({
      where: { id: candidate.id, version: candidate.version, status: 'QUEUED' },
      data: {
        status: 'CLAIMED',
        claimedBy: workerId,
        claimedAt: new Date(),
        waitTimeMs: Date.now() - fullJob.createdAt.getTime(),
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) {
      // Race — another worker claimed it; recurse to try again
      return claimNextJob(workerId, queueIds);
    }
    const job = await db.job.findUnique({ where: { id: candidate.id } });
    if (!job) return null;

    await broadcast({
      event: 'job.status_changed',
      data: { id: job.id, status: 'CLAIMED', workerId, queueId: job.queueId },
      namespace: 'jobs',
    });

    return job as unknown as Job;
  } catch (err) {
    logger.warn('Job claim failed', { jobId: candidate.id, workerId, error: err instanceof Error ? err.message : String(err) }, 'job_claim_failed');
    return null;
  }
}

/**
 * Mark a claimed job as RUNNING and create a JobExecution record.
 */
export async function startJobExecution(
  jobId: string,
  workerId: string,
  organizationId: string,
): Promise<{ job: Job; executionId: string }> {
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job) throw new NotFoundError('Job', jobId);
  if (job.status !== 'CLAIMED') {
    throw new ConflictError(`Job must be CLAIMED to start, got ${job.status}`);
  }
  assertTransition(job.status as JobStatus, 'RUNNING');

  const execution = await db.jobExecution.create({
    data: {
      jobId,
      workerId,
      status: 'RUNNING',
      startedAt: new Date(),
    },
  });

  const updated = await db.job.update({
    where: { id: jobId },
    data: {
      status: 'RUNNING',
      startedAt: new Date(),
      attemptCount: { increment: 1 },
      version: { increment: 1 },
      updatedBy: workerId,
    },
  });

  await broadcast({
    event: 'job.status_changed',
    data: { id: jobId, status: 'RUNNING', workerId, organizationId, attempt: updated.attemptCount },
    namespace: 'jobs',
    room: `org:${organizationId}`,
  });

  return { job: updated as unknown as Job, executionId: execution.id };
}

/**
 * Complete a job successfully.
 */
export async function completeJob(
  jobId: string,
  workerId: string,
  organizationId: string,
  result?: Record<string, unknown>,
  executionId?: string,
): Promise<Job> {
  const job = await db.job.findUnique({ where: { id: jobId } });
  if (!job) throw new NotFoundError('Job', jobId);
  if (job.status !== 'RUNNING') throw new ConflictError(`Job must be RUNNING to complete, got ${job.status}`);
  assertTransition(job.status as JobStatus, 'COMPLETED');

  const now = new Date();
  const durationMs = job.startedAt ? now.getTime() - job.startedAt.getTime() : null;

  if (executionId) {
    await db.jobExecution.update({
      where: { id: executionId },
      data: {
        status: 'COMPLETED',
        completedAt: now,
        durationMs: durationMs ?? undefined,
        output: JSON.stringify(result || {}),
      },
    });
  }

  // Increment queue's daily processed counter
  await db.queue.update({
    where: { id: job.queueId },
    data: { jobsProcessedToday: { increment: 1 } },
  });

  const updated = await db.job.update({
    where: { id: jobId },
    data: {
      status: 'COMPLETED',
      completedAt: now,
      result: JSON.stringify(result || {}),
      version: { increment: 1 },
      updatedBy: workerId,
    },
  });

  await recordAudit({
    actorId: workerId,
    organizationId,
    action: 'JOB_COMPLETED',
    resourceType: 'Job',
    resourceId: jobId,
    details: { durationMs, attemptCount: job.attemptCount },
  });

  await broadcast({
    event: 'job.completed',
    data: { id: jobId, queueId: job.queueId, durationMs, organizationId },
    namespace: 'jobs',
    room: `org:${organizationId}`,
  });

  return updated as unknown as Job;
}

/**
 * Fail a job — evaluate retry policy, route to DLQ if exhausted.
 */
export async function failJob(
  jobId: string,
  workerId: string,
  organizationId: string,
  errorMessage: string,
  stackTrace?: string,
  executionId?: string,
): Promise<{ job: Job; retried: boolean; dlq: boolean }> {
  const job = await db.job.findUnique({
    where: { id: jobId },
    include: { queue: { include: { retryPolicy: true } } },
  });
  if (!job) throw new NotFoundError('Job', jobId);
  if (job.status !== 'RUNNING' && job.status !== 'CLAIMED') {
    throw new ConflictError(`Job must be RUNNING or CLAIMED to fail, got ${job.status}`);
  }
  assertTransition(job.status as JobStatus, 'FAILED');

  const now = new Date();
  const durationMs = job.startedAt ? now.getTime() - job.startedAt.getTime() : null;

  if (executionId) {
    await db.jobExecution.update({
      where: { id: executionId },
      data: {
        status: 'FAILED',
        completedAt: now,
        durationMs: durationMs ?? undefined,
        error: JSON.stringify({ message: errorMessage, stackTrace }),
      },
    });
  }

  // Default policy if none attached to queue
  const policy = job.queue.retryPolicy || {
    strategy: 'EXPONENTIAL',
    maxRetries: job.queue.maxRetries,
    baseDelayMs: 1000,
    maxDelayMs: 3600000,
    multiplier: 2.0,
    linearIncrementMs: 1000,
    jitterEnabled: true,
  };

  const evalResult = evaluateRetry(job.attemptCount + 1, policy);

  let updated: Job;
  let retried = false;
  let dlq = false;

  if (evalResult.retry) {
    // Re-queue with backoff
    const scheduledAt = new Date(Date.now() + evalResult.delayMs);
    updated = await db.job.update({
      where: { id: jobId },
      data: {
        status: 'QUEUED',
        scheduledAt,
        errorMessage,
        version: { increment: 1 },
        updatedBy: workerId,
        // Note: attemptCount was already incremented at start; on next claim/start it will increment again
      },
    }) as unknown as Job;
    retried = true;

    await recordAudit({
      actorId: workerId,
      organizationId,
      action: 'JOB_RETRY_SCHEDULED',
      resourceType: 'Job',
      resourceId: jobId,
      details: { attempt: job.attemptCount + 1, delayMs: evalResult.delayMs, reason: errorMessage },
    });

    await broadcast({
      event: 'job.retry_scheduled',
      data: { id: jobId, attempt: job.attemptCount + 1, scheduledAt, organizationId },
      namespace: 'jobs',
      room: `org:${organizationId}`,
    });
  } else {
    // Permanently failed — route to DLQ if enabled
    updated = await db.job.update({
      where: { id: jobId },
      data: {
        status: 'FAILED',
        errorMessage,
        completedAt: now,
        version: { increment: 1 },
        updatedBy: workerId,
      },
    }) as unknown as Job;

    if (job.queue.deadLetterEnabled) {
      await db.deadLetterQueue.create({
        data: {
          jobId,
          failedAt: now,
          errorMessage,
          stackTrace,
          attemptCount: job.attemptCount,
          status: 'PENDING_REVIEW',
        },
      });
      dlq = true;

      await recordAudit({
        actorId: workerId,
        organizationId,
        action: 'JOB_DLQ_ENTRY',
        resourceType: 'Job',
        resourceId: jobId,
        details: { attemptCount: job.attemptCount, reason: errorMessage },
      });

      await broadcast({
        event: 'job.dlq_entry',
        data: { id: jobId, queueId: job.queueId, organizationId, attemptCount: job.attemptCount },
        namespace: 'jobs',
        room: `org:${organizationId}`,
      });
    }

    await broadcast({
      event: 'job.failed',
      data: { id: jobId, queueId: job.queueId, organizationId, permanent: true },
      namespace: 'jobs',
      room: `org:${organizationId}`,
    });
  }

  return { job: updated, retried, dlq };
}

/**
 * Re-queue a job from DLQ for reprocessing.
 * F-JOB-05: Requeue failed jobs from DLQ with optional payload modification.
 */
export async function requeueFromDlq(
  dlqId: string,
  actorId: string,
  organizationId: string,
  newPayload?: Record<string, unknown>,
): Promise<Job> {
  const dlq = await db.deadLetterQueue.findUnique({
    where: { id: dlqId },
    include: { job: true },
  });
  if (!dlq) throw new NotFoundError('DLQ entry', dlqId);
  if (dlq.status === 'REQUEUED') throw new ConflictError('DLQ entry already requeued');

  await db.deadLetterQueue.update({
    where: { id: dlqId },
    data: { status: 'REQUEUED' },
  });

  const job = await db.job.update({
    where: { id: dlq.jobId },
    data: {
      status: 'QUEUED',
      scheduledAt: new Date(),
      attemptCount: 0,
      ...(newPayload ? { payload: JSON.stringify(newPayload) } : {}),
      errorMessage: null,
      version: { increment: 1 },
      updatedBy: actorId,
    },
  }) as unknown as Job;

  await recordAudit({
    actorId,
    organizationId,
    action: 'JOB_REQUEUED_FROM_DLQ',
    resourceType: 'Job',
    resourceId: dlq.jobId,
    details: { dlqId, newPayloadProvided: !!newPayload },
  });

  await broadcast({
    event: 'job.requeued',
    data: { id: dlq.jobId, organizationId },
    namespace: 'jobs',
    room: `org:${organizationId}`,
  });

  return job;
}

/**
 * Reclaim orphaned jobs from a worker that went offline.
 * Per NFR-R02: jobs reclaimed within 30 seconds.
 */
export async function reclaimJobsFromWorker(workerId: string): Promise<number> {
  const result = await db.job.updateMany({
    where: {
      claimedBy: workerId,
      status: { in: ['CLAIMED', 'RUNNING'] },
    },
    data: {
      status: 'QUEUED',
      claimedBy: null,
      claimedAt: null,
      version: { increment: 1 },
    },
  });
  if (result.count > 0) {
    logger.warn('Reclaimed orphaned jobs', { workerId, count: result.count }, 'jobs_reclaimed');
    await broadcast({
      event: 'jobs.reclaimed',
      data: { workerId, count: result.count },
      namespace: 'jobs',
    });
  }
  return result.count;
}
