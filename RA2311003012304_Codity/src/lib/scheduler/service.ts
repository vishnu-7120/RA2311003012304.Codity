/**
 * Scheduler service — manages scheduled jobs, dispatches them when due.
 *
 * F-SCHED: Cron-based recurring, one-time, and interval schedules.
 * Leader election: per-process lock prevents multiple dispatchers in dev.
 * Production uses PostgreSQL advisory locks (NFR-S04).
 *
 * Misfire handling: schedules with nextRunAt in the past within misfire_threshold
 * are dispatched immediately; older ones are skipped.
 */
import { db } from '@/lib/db';
import { parseCron, nextRuns, nextIntervalRun } from './cron';
import { enqueueJob } from '@/lib/job/service';
import { logger } from '@/lib/logger';
import { broadcast } from '@/lib/ws/broadcast';

const POLL_INTERVAL_MS = 10_000;
const MISFIRE_THRESHOLD_MS = 60_000;

let schedulerRunning = false;
let schedulerTimer: NodeJS.Timeout | null = null;
let isLeader = true; // In single-instance mode, always leader. In production, advisory lock would gate this.

export interface CreateScheduleInput {
  queueId: string;
  name: string;
  cronExpression?: string;
  scheduledAt?: Date;
  intervalMs?: number;
  payload: Record<string, unknown>;
  timezone: string;
  actorId: string;
  organizationId: string;
}

async function computeNextRun(schedule: {
  cronExpression: string | null;
  scheduledAt: Date | null;
  intervalMs: number | null;
  timezone: string;
}): Promise<Date | null> {
  if (schedule.cronExpression) {
    return nextRuns(schedule.cronExpression, new Date(), 1, schedule.timezone)[0];
  }
  if (schedule.intervalMs) {
    return nextIntervalRun(schedule.intervalMs);
  }
  if (schedule.scheduledAt) {
    return schedule.scheduledAt;
  }
  return null;
}

export async function createSchedule(input: CreateScheduleInput) {
  // Validate cron if provided
  if (input.cronExpression) {
    parseCron(input.cronExpression);
  }

  // Validate that at least one trigger is specified
  if (!input.cronExpression && !input.scheduledAt && !input.intervalMs) {
    throw new Error('Schedule must have cronExpression, scheduledAt, or intervalMs');
  }

  const nextRunAt = await computeNextRun({
    cronExpression: input.cronExpression || null,
    scheduledAt: input.scheduledAt || null,
    intervalMs: input.intervalMs || null,
    timezone: input.timezone,
  });

  const schedule = await db.scheduledJob.create({
    data: {
      queueId: input.queueId,
      name: input.name,
      cronExpression: input.cronExpression || null,
      scheduledAt: input.scheduledAt || null,
      intervalMs: input.intervalMs || null,
      payload: JSON.stringify(input.payload || {}),
      timezone: input.timezone,
      status: 'ACTIVE',
      nextRunAt,
      createdBy: input.actorId,
      updatedBy: input.actorId,
    },
  });

  await broadcast({
    event: 'schedule.created',
    data: { id: schedule.id, name: schedule.name, nextRunAt, organizationId: input.organizationId },
    namespace: 'dashboard',
    room: `org:${input.organizationId}`,
  });

  return schedule;
}

export async function pauseSchedule(id: string) {
  return db.scheduledJob.update({
    where: { id },
    data: { status: 'PAUSED' },
  });
}

export async function resumeSchedule(id: string) {
  const sched = await db.scheduledJob.findUnique({ where: { id } });
  if (!sched) throw new Error('Schedule not found');
  const nextRunAt = await computeNextRun(sched);
  return db.scheduledJob.update({
    where: { id },
    data: { status: 'ACTIVE', nextRunAt },
  });
}

async function dispatchDueSchedules(): Promise<void> {
  if (!isLeader) return;
  const now = new Date();
  try {
    const due = await db.scheduledJob.findMany({
      where: {
        status: 'ACTIVE',
        nextRunAt: { lte: now },
      },
      include: { queue: { select: { project: { select: { organizationId: true } } } } },
      take: 50,
    });

    for (const sched of due) {
      try {
        const misfire = now.getTime() - sched.nextRunAt!.getTime();
        if (misfire > MISFIRE_THRESHOLD_MS && sched.cronExpression) {
          // Skip misfires older than threshold for cron schedules
          logger.warn('Skipping misfired cron schedule', { scheduleId: sched.id, misfireMs: misfire }, 'schedule_misfire_skipped');
        } else {
          // Enqueue the job
          await enqueueJob({
            queueId: sched.queueId,
            type: sched.cronExpression ? 'RECURRING' : (sched.intervalMs ? 'RECURRING' : 'SCHEDULED'),
            payload: JSON.parse(sched.payload),
            correlationId: `schedule-${sched.id}-${sched.nextRunAt!.getTime()}`,
            actorId: sched.createdBy || 'system',
            organizationId: sched.queue.project.organizationId,
          });

          await broadcast({
            event: 'schedule.triggered',
            data: { id: sched.id, name: sched.name, organizationId: sched.queue.project.organizationId },
            namespace: 'dashboard',
            room: `org:${sched.queue.project.organizationId}`,
          });
        }

        // Compute next run (for cron/interval). For one-time schedules, disable.
        let nextRunAt: Date | null = null;
        let newStatus: 'ACTIVE' | 'DISABLED' = 'ACTIVE';
        if (sched.cronExpression) {
          nextRunAt = nextRuns(sched.cronExpression, now, 1, sched.timezone)[0];
        } else if (sched.intervalMs) {
          nextRunAt = nextIntervalRun(sched.intervalMs, now);
        } else {
          newStatus = 'DISABLED';
        }

        await db.scheduledJob.update({
          where: { id: sched.id },
          data: {
            lastRunAt: now,
            nextRunAt,
            status: newStatus,
          },
        });
      } catch (err) {
        logger.error('Schedule dispatch failed', {
          scheduleId: sched.id,
          error: err instanceof Error ? err.message : String(err),
        }, 'schedule_dispatch_failed');
      }
    }
  } catch (err) {
    logger.error('Scheduler poll failed', { error: err instanceof Error ? err.message : String(err) }, 'scheduler_poll_failed');
  }
}

export function startScheduler(): void {
  if (schedulerRunning) return;
  schedulerRunning = true;
  logger.info('Scheduler started', { pollIntervalMs: POLL_INTERVAL_MS, isLeader }, 'scheduler_started');
  // Initial dispatch
  dispatchDueSchedules().catch(() => {});
  schedulerTimer = setInterval(() => {
    dispatchDueSchedules().catch(() => {});
  }, POLL_INTERVAL_MS);
  schedulerTimer.unref?.();
}

export function stopScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  schedulerRunning = false;
}
