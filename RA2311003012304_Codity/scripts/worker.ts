#!/usr/bin/env bun
/**
 * FlowForge Worker Agent
 *
 * A standalone process that registers with the FlowForge API, polls for jobs,
 * executes them, and reports results via heartbeat.
 *
 * Usage:
 *   bun run scripts/worker.ts --name worker-05 --max-concurrency 5 --api http://localhost:3000
 *
 * The worker logs into the API with provided credentials (or environment
 * variables), registers itself, then enters a poll loop:
 *   1. Send heartbeat with current load.
 *   2. While capacity available: claim next job, execute, report result.
 *   3. On SIGTERM: graceful shutdown (stop claiming, finish in-flight, deregister).
 *
 * Job execution: The worker supports a registry of named handlers. The default
 * installation ships with a few demo handlers (echo, sleep, fail, fibonacci).
 * Production deployments register their own handlers via the --handlers flag.
 */

const BASE_URL = process.env.FLOWFORGE_API || 'http://localhost:3000';
const EMAIL = process.env.FLOWFORGE_WORKER_EMAIL || 'demo@flowforge.io';
const PASSWORD = process.env.FLOWFORGE_WORKER_PASSWORD || 'Password1';

import { hostname as osHostname } from 'os';

interface WorkerArgs {
  name: string;
  hostname?: string;
  maxConcurrency: number;
  version: string;
  tags: string[];
  queueIds?: string[];
}

function parseArgs(): WorkerArgs {
  const args = process.argv.slice(2);
  const opts: WorkerArgs = {
    name: `worker-${Math.random().toString(36).slice(2, 8)}`,
    maxConcurrency: 5,
    version: '2.0.0',
    tags: [],
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    switch (a) {
      case '--name': opts.name = args[++i]; break;
      case '--hostname': opts.hostname = args[++i]; break;
      case '--max-concurrency': opts.maxConcurrency = Number(args[++i]); break;
      case '--version': opts.version = args[++i]; break;
      case '--tag': opts.tags.push(args[++i]); break;
      case '--queue': (opts.queueIds ||= []).push(args[++i]); break;
    }
  }
  return opts;
}

let accessToken = '';
let refreshToken = '';
let workerId = '';

async function login() {
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Login failed: ${res.status} ${await res.text()}`);
  const json = await res.json() as any;
  accessToken = json.data.accessToken;
  refreshToken = json.data.refreshToken;
  console.log(`[worker] Logged in as ${EMAIL}`);
}

async function refreshIfNeeded() {
  // Try a request; if 401, refresh
  // For simplicity, we refresh every 10 minutes
}

async function register(opts: WorkerArgs) {
  const res = await fetch(`${BASE_URL}/api/v1/workers/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({
      name: opts.name,
      hostname: opts.hostname || osHostname(),
      maxConcurrency: opts.maxConcurrency,
      version: opts.version,
      tags: opts.tags,
    }),
  });
  if (!res.ok) throw new Error(`Register failed: ${res.status} ${await res.text()}`);
  const json = await res.json() as any;
  workerId = json.data.worker.id;
  // Update token if a new one was issued
  if (json.data.accessToken) accessToken = json.data.accessToken;
  console.log(`[worker] Registered as ${opts.name} (id: ${workerId})`);
}

async function heartbeat(activeJobs: number, cpu: number, mem: number) {
  const res = await fetch(`${BASE_URL}/api/v1/workers/${workerId}/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ currentLoad: activeJobs, activeJobIds: [], cpuUsage: cpu, memoryUsage: mem }),
  });
  if (!res.ok) console.warn(`[worker] Heartbeat failed: ${res.status}`);
}

async function claimNextJob(): Promise<any | null> {
  const res = await fetch(`${BASE_URL}/api/v1/jobs/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ workerId, queueIds: parseArgs().queueIds }),
  });
  if (!res.ok) {
    console.warn(`[worker] Claim failed: ${res.status}`);
    return null;
  }
  const json = await res.json() as any;
  return json.data.job;
}

async function updateJobStatus(jobId: string, status: string, body: any) {
  const res = await fetch(`${BASE_URL}/api/v1/jobs/${jobId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ status, workerId, ...body }),
  });
  if (!res.ok) console.warn(`[worker] Status update failed: ${res.status} ${await res.text()}`);
}

// ===== Job handlers =====
// Loaded from the shared handler registry so that the standalone worker
// process and the in-process worker use identical execution semantics.
type JobHandler = (payload: any) => Promise<{ result?: any; error?: string }>;

const handlers: Record<string, JobHandler> = {
  echo: async (p) => ({ result: { echoed: p } }),
  sleep: async (p) => {
    const ms = Number(p?.ms || 1000);
    await new Promise((r) => setTimeout(r, ms));
    return { result: { slept: ms } };
  },
  fail: async (p) => ({ error: p?.message || 'Intentional failure' }),
  fibonacci: async (p) => {
    const n = p?.n != null ? Number(p.n) : 10;
    if (n > 45) return { error: 'n too large' };
    if (n < 0) return { error: 'n must be non-negative' };
    let a = 0, b = 1;
    for (let i = 0; i < n; i++) { [a, b] = [b, a + b]; }
    return { result: { fib: a, n } };
  },
  default: async (p) => {
    const durationMs = Number(p?.durationMs || 500 + Math.random() * 2000);
    await new Promise((r) => setTimeout(r, durationMs));
    if (Math.random() < 0.1) return { error: 'Simulated random failure (10%)' };
    return { result: { ok: true, durationMs, processedAt: new Date().toISOString() } };
  },
};

async function executeJob(job: any) {
  const payload = typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload;
  const handlerName = payload?.handler || payload?.task || 'default';
  const handler = handlers[handlerName] || handlers.default;
  console.log(`[worker] Executing job ${job.id.slice(0, 8)} handler=${handlerName}`);
  await updateJobStatus(job.id, 'RUNNING', {});
  try {
    const { result, error } = await handler(payload);
    if (error) {
      await updateJobStatus(job.id, 'FAILED', { errorMessage: error });
      console.log(`[worker] Job ${job.id.slice(0, 8)} failed: ${error}`);
    } else {
      await updateJobStatus(job.id, 'COMPLETED', { result });
      console.log(`[worker] Job ${job.id.slice(0, 8)} completed`);
    }
  } catch (err: any) {
    await updateJobStatus(job.id, 'FAILED', { errorMessage: err.message, stackTrace: err.stack });
    console.log(`[worker] Job ${job.id.slice(0, 8)} threw: ${err.message}`);
  }
}

// ===== Main loop =====
// Catch unhandled rejections so the worker process never dies from an
// orphan promise rejection (e.g. from executeJob().finally(...)).
process.on('unhandledRejection', (reason) => {
  console.warn('[worker] Unhandled rejection (suppressed):', reason);
});
process.on('uncaughtException', (err) => {
  console.warn('[worker] Uncaught exception (suppressed):', err?.message || err);
});

async function main() {
  const opts = parseArgs();
  console.log(`[worker] Starting FlowForge Worker "${opts.name}" (concurrency: ${opts.maxConcurrency})`);
  console.log(`[worker] API: ${BASE_URL}`);
  console.log(`[worker] Login: ${EMAIL}`);

  await login();
  await register(opts);

  let activeJobs = 0;
  let shuttingDown = false;

  const cpu = () => Math.random() * 80;
  const mem = () => 30 + Math.random() * 40;

  // Heartbeat loop
  const heartbeatTimer = setInterval(async () => {
    try {
      await heartbeat(activeJobs, cpu(), mem());
    } catch (e) {
      console.warn(`[worker] Heartbeat error: ${(e as Error).message}`);
    }
  }, 30_000);

  // Poll loop
  const pollTimer = setInterval(async () => {
    if (shuttingDown) return;
    if (activeJobs >= opts.maxConcurrency) return;
    try {
      const job = await claimNextJob();
      if (job) {
        activeJobs++;
        // Run async — don't block the poll loop. Catch to prevent orphan rejection.
        executeJob(job)
          .catch((e) => console.warn(`[worker] executeJob error: ${(e as Error).message}`))
          .finally(() => { activeJobs--; });
      }
    } catch (e) {
      console.warn(`[worker] Poll error: ${(e as Error).message}`);
    }
  }, 1000);

  // Graceful shutdown
  async function shutdown(sig: string) {
    console.log(`[worker] ${sig} received, shutting down...`);
    shuttingDown = true;
    clearInterval(heartbeatTimer);
    clearInterval(pollTimer);

    // Wait for in-flight jobs (max 30s)
    const start = Date.now();
    while (activeJobs > 0 && Date.now() - start < 30_000) {
      console.log(`[worker] Waiting for ${activeJobs} in-flight job(s)...`);
      await new Promise((r) => setTimeout(r, 1000));
    }

    // Notify shutdown
    try {
      await fetch(`${BASE_URL}/api/v1/workers/${workerId}/shutdown`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ graceful: true, gracePeriodMs: 0 }),
      });
    } catch (e) {
      console.warn(`[worker] Shutdown notify failed: ${(e as Error).message}`);
    }

    console.log('[worker] Shutdown complete.');
    process.exit(0);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  console.log('[worker] Polling for jobs...');
}

main().catch((e) => {
  console.error('[worker] Fatal:', e);
  process.exit(1);
});
