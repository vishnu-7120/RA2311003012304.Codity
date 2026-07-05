/**
 * Seed script — creates demo data for the FlowForge platform.
 * Creates a demo user, organization, project, queues, jobs, workers, schedules.
 *
 * Run with: bun run /home/z/my-project/scripts/seed.ts
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const db = new PrismaClient();

async function main() {
  console.log('Seeding FlowForge demo data...');

  // Demo user
  const passwordHash = await bcrypt.hash('Password1', 12);
  const user = await db.user.upsert({
    where: { email: 'demo@flowforge.io' },
    update: {},
    create: {
      email: 'demo@flowforge.io',
      passwordHash,
      firstName: 'Demo',
      lastName: 'User',
      status: 'ACTIVE',
    },
  });
  console.log(`  User: ${user.email}`);

  // Organization
  const org = await db.organization.upsert({
    where: { slug: 'demo-org' },
    update: {},
    create: {
      name: 'Demo Organization',
      slug: 'demo-org',
      ownerId: user.id,
      createdBy: user.id,
      updatedBy: user.id,
    },
  });
  console.log(`  Organization: ${org.slug}`);

  // Membership
  await db.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: org.id, userId: user.id } },
    update: {},
    create: { organizationId: org.id, userId: user.id, role: 'OWNER' },
  });

  // Projects
  const projects = await Promise.all([
    db.project.upsert({
      where: { organizationId_slug: { organizationId: org.id, slug: 'payments' } },
      update: {},
      create: { organizationId: org.id, name: 'Payments', slug: 'payments', description: 'Payment processing workflows', createdBy: user.id, updatedBy: user.id },
    }),
    db.project.upsert({
      where: { organizationId_slug: { organizationId: org.id, slug: 'notifications' } },
      update: {},
      create: { organizationId: org.id, name: 'Notifications', slug: 'notifications', description: 'Email & push notifications', createdBy: user.id, updatedBy: user.id },
    }),
    db.project.upsert({
      where: { organizationId_slug: { organizationId: org.id, slug: 'data-pipeline' } },
      update: {},
      create: { organizationId: org.id, name: 'Data Pipeline', slug: 'data-pipeline', description: 'ETL and data sync jobs', createdBy: user.id, updatedBy: user.id },
    }),
  ]);
  console.log(`  ${projects.length} projects`);

  // Retry policies
  let exponentialPolicy = await db.retryPolicy.findFirst({ where: { name: 'Default Exponential' } });
  if (!exponentialPolicy) {
    exponentialPolicy = await db.retryPolicy.create({ data: { name: 'Default Exponential', strategy: 'EXPONENTIAL', maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 60000, multiplier: 2.0, jitterEnabled: true } });
  }
  let fixedPolicy = await db.retryPolicy.findFirst({ where: { name: 'Fixed 5s' } });
  if (!fixedPolicy) {
    fixedPolicy = await db.retryPolicy.create({ data: { name: 'Fixed 5s', strategy: 'FIXED', maxRetries: 5, baseDelayMs: 5000, maxDelayMs: 300000, multiplier: 1.0, jitterEnabled: false } });
  }
  console.log(`  Retry policies: ${exponentialPolicy.name}, ${fixedPolicy.name}`);

  // Queues
  const queues = await Promise.all([
    db.queue.upsert({
      where: { projectId_name: { projectId: projects[0].id, name: 'high-priority' } },
      update: {},
      create: { projectId: projects[0].id, name: 'high-priority', priority: 10, concurrency: 5, timeoutSeconds: 60, retryPolicyId: exponentialPolicy.id, maxRetries: 3, createdBy: user.id, updatedBy: user.id },
    }),
    db.queue.upsert({
      where: { projectId_name: { projectId: projects[0].id, name: 'standard' } },
      update: {},
      create: { projectId: projects[0].id, name: 'standard', priority: 5, concurrency: 3, timeoutSeconds: 300, retryPolicyId: exponentialPolicy.id, maxRetries: 3, createdBy: user.id, updatedBy: user.id },
    }),
    db.queue.upsert({
      where: { projectId_name: { projectId: projects[1].id, name: 'email-batch' } },
      update: {},
      create: { projectId: projects[1].id, name: 'email-batch', priority: 3, concurrency: 10, timeoutSeconds: 120, retryPolicyId: fixedPolicy.id, maxRetries: 5, createdBy: user.id, updatedBy: user.id },
    }),
    db.queue.upsert({
      where: { projectId_name: { projectId: projects[2].id, name: 'etl-tasks' } },
      update: {},
      create: { projectId: projects[2].id, name: 'etl-tasks', priority: 1, concurrency: 2, timeoutSeconds: 600, retryPolicyId: exponentialPolicy.id, maxRetries: 2, createdBy: user.id, updatedBy: user.id },
    }),
  ]);
  console.log(`  ${queues.length} queues`);

  // Workers
  const workers = await Promise.all([
    db.worker.upsert({ where: { name: 'worker-01' }, update: { status: 'ONLINE', lastHeartbeatAt: new Date(), currentLoad: 2 }, create: { name: 'worker-01', hostname: 'host-01', status: 'ONLINE', maxConcurrency: 5, currentLoad: 2, version: '2.0.0', cpuUsage: 35, memoryUsage: 48, lastHeartbeatAt: new Date() } }),
    db.worker.upsert({ where: { name: 'worker-02' }, update: { status: 'ONLINE', lastHeartbeatAt: new Date(), currentLoad: 4 }, create: { name: 'worker-02', hostname: 'host-02', status: 'ONLINE', maxConcurrency: 5, currentLoad: 4, version: '2.0.0', cpuUsage: 72, memoryUsage: 65, lastHeartbeatAt: new Date() } }),
    db.worker.upsert({ where: { name: 'worker-03' }, update: { status: 'ONLINE', lastHeartbeatAt: new Date(), currentLoad: 1 }, create: { name: 'worker-03', hostname: 'host-03', status: 'ONLINE', maxConcurrency: 3, currentLoad: 1, version: '2.0.0', cpuUsage: 22, memoryUsage: 35, lastHeartbeatAt: new Date() } }),
    db.worker.upsert({ where: { name: 'worker-04' }, update: { status: 'ONLINE', lastHeartbeatAt: new Date(), currentLoad: 3 }, create: { name: 'worker-04', hostname: 'host-04', status: 'ONLINE', maxConcurrency: 5, currentLoad: 3, version: '2.0.0', cpuUsage: 55, memoryUsage: 50, lastHeartbeatAt: new Date() } }),
  ]);
  console.log(`  ${workers.length} workers`);

  // Jobs — various statuses across the last 24h
  const now = new Date();
  const statuses = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'COMPLETED', 'FAILED', 'COMPLETED', 'RUNNING', 'QUEUED', 'QUEUED', 'SCHEDULED', 'COMPLETED', 'FAILED'] as const;
  const types = ['IMMEDIATE', 'IMMEDIATE', 'DELAYED', 'IMMEDIATE', 'IMMEDIATE', 'RECURRING', 'IMMEDIATE', 'IMMEDIATE', 'DELAYED', 'SCHEDULED', 'BATCH', 'IMMEDIATE'] as const;

  let jobCount = 0;
  for (let i = 0; i < 50; i++) {
    const queue = queues[i % queues.length];
    const status = statuses[i % statuses.length];
    const type = types[i % types.length];
    const createdAt = new Date(now.getTime() - Math.random() * 24 * 60 * 60 * 1000);
    const startedAt = status !== 'QUEUED' && status !== 'SCHEDULED' ? new Date(createdAt.getTime() + Math.random() * 60_000) : null;
    const completedAt = ['COMPLETED', 'FAILED'].includes(status) && startedAt ? new Date(startedAt.getTime() + Math.random() * 30_000) : null;
    const durationMs = startedAt && completedAt ? completedAt.getTime() - startedAt.getTime() : null;
    const waitTimeMs = startedAt ? startedAt.getTime() - createdAt.getTime() : null;

    const job = await db.job.create({
      data: {
        queueId: queue.id,
        type: type as any,
        status: status as any,
        priority: Math.floor(Math.random() * 10),
        payload: JSON.stringify({ task: `task-${i}`, data: { value: i } }),
        result: status === 'COMPLETED' ? JSON.stringify({ success: true, duration: durationMs }) : null,
        errorMessage: status === 'FAILED' ? 'Connection timeout to external service' : null,
        scheduledAt: type === 'SCHEDULED' ? new Date(now.getTime() + Math.random() * 60 * 60 * 1000) : (type === 'DELAYED' ? new Date(createdAt.getTime() + 60_000) : null),
        claimedBy: ['RUNNING', 'COMPLETED', 'FAILED'].includes(status) ? workers[i % workers.length].id : null,
        claimedAt: startedAt,
        startedAt,
        completedAt,
        attemptCount: status === 'FAILED' ? 3 : (status === 'COMPLETED' ? (Math.random() > 0.8 ? 2 : 1) : 0),
        maxAttempts: 4,
        waitTimeMs,
        createdAt,
        createdBy: user.id,
        updatedBy: user.id,
        correlationId: `seed-${i}`,
      },
    });
    jobCount++;

    // JobExecution for completed/failed
    if (startedAt && (status === 'COMPLETED' || status === 'FAILED')) {
      await db.jobExecution.create({
        data: {
          jobId: job.id,
          workerId: workers[i % workers.length].id,
          status: status === 'COMPLETED' ? 'COMPLETED' : 'FAILED',
          startedAt,
          completedAt,
          durationMs,
          output: status === 'COMPLETED' ? JSON.stringify({ ok: true }) : null,
          error: status === 'FAILED' ? JSON.stringify({ message: 'Connection timeout' }) : null,
        },
      });
    }

    // DLQ entry for some failed jobs
    if (status === 'FAILED' && i % 5 === 0) {
      await db.deadLetterQueue.create({
        data: {
          jobId: job.id,
          failedAt: completedAt || now,
          errorMessage: 'Connection timeout to external service',
          stackTrace: 'Error: Connection timeout\n    at fetchResource (api.js:42)\n    at processJob (worker.js:128)',
          attemptCount: 3,
          status: 'PENDING_REVIEW',
        },
      });
    }
  }
  console.log(`  ${jobCount} jobs`);

  // Schedules
  await db.scheduledJob.create({
    data: {
      queueId: queues[0].id,
      name: 'Daily Reconciliation',
      cronExpression: '0 2 * * *',
      payload: JSON.stringify({ type: 'reconciliation' }),
      timezone: 'UTC',
      status: 'ACTIVE',
      nextRunAt: new Date(now.getTime() + 6 * 60 * 60 * 1000),
      createdBy: user.id,
      updatedBy: user.id,
    },
  });
  await db.scheduledJob.create({
    data: {
      queueId: queues[2].id,
      name: 'Hourly Digest Email',
      cronExpression: '0 * * * *',
      payload: JSON.stringify({ type: 'digest' }),
      timezone: 'UTC',
      status: 'ACTIVE',
      nextRunAt: new Date(now.getTime() + 30 * 60 * 1000),
      createdBy: user.id,
      updatedBy: user.id,
    },
  });
  console.log('  2 schedules');

  // Notifications
  await db.notification.create({
    data: { organizationId: org.id, type: 'WORKER_OFFLINE', severity: 'CRITICAL', title: 'Worker "worker-05" went offline', message: 'Heartbeat timeout after 90 seconds.', status: 'UNREAD' },
  });
  await db.notification.create({
    data: { organizationId: org.id, type: 'QUEUE_OVERFLOW', severity: 'WARNING', title: 'Queue "etl-tasks" depth high', message: 'Queue depth reached 1,250 jobs.', status: 'UNREAD' },
  });
  await db.notification.create({
    data: { organizationId: org.id, type: 'DLQ_OVERFLOW', severity: 'WARNING', title: 'DLQ entries above threshold', message: '10 jobs in DLQ awaiting review.', status: 'READ' },
  });
  console.log('  3 notifications');

  console.log('Seed complete. Login with: demo@flowforge.io / Password1');
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error('Seed failed:', e);
    await db.$disconnect();
    process.exit(1);
  });
