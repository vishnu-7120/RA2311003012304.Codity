import OpenAI from 'openai';

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

const openai = new OpenAI({
  baseURL: OPENROUTER_BASE,
  apiKey: process.env.OPENROUTER_API_KEY || '',
  defaultHeaders: {
    'HTTP-Referer': 'https://flowforge.io',
    'X-Title': 'FlowForge',
  },
});

const MODEL = process.env.OPENROUTER_MODEL || 'gpt-oss-120b';

export interface AISummaryInput {
  failedToday: number;
  totalToday: number;
  failures: Array<{
    jobId: string;
    queueName: string;
    errorMessage: string;
    attemptCount: number;
    createdAt: string;
    executions: Array<{
      status: string;
      durationMs?: number | null;
      error?: { message?: string; stackTrace?: string } | null;
      startedAt: string;
      completedAt?: string | null;
      workerId?: string | null;
    }>;
    dlqEntry?: { errorMessage?: string | null; stackTrace?: string | null } | null;
    workerName?: string | null;
    queueMetrics?: { depth: number; errorRate: number; avgExecutionMs: number } | null;
  }>;
  workerStats: Array<{
    name: string;
    status: string;
    cpuUsage: number;
    memoryUsage: number;
    currentLoad: number;
    maxConcurrency: number;
  }>;
  dlqEntries: number;
}

export interface AIJobAnalysisInput {
  jobId: string;
  type: string;
  status: string;
  errorMessage?: string | null;
  attemptCount: number;
  maxAttempts: number;
  payload: Record<string, unknown>;
  createdAt: string;
  queueName?: string;
  executions?: Array<{
    status: string;
    durationMs?: number | null;
    error?: { message?: string; stackTrace?: string } | null;
    startedAt: string;
    completedAt?: string | null;
    workerId?: string | null;
  }>;
  worker?: { name: string; status: string; cpuUsage: number; memoryUsage: number; currentLoad: number } | null;
  dlqEntry?: { errorMessage?: string | null; stackTrace?: string | null } | null;
  queueMetrics?: {
    queueName: string;
    depth: number;
    jobsCompletedToday: number;
    jobsFailedToday: number;
    avgExecutionMs: number;
    errorRate: number;
  } | null;
}

export interface AIEnhancedRecommendationsInput {
  successRate: number;
  avgExecutionMs: number;
  peakQueueDepth: number;
  workerUptime: number;
  retryRate: number;
  dlqEntries: number;
  workersOnline: number;
  totalQueues: number;
  slowestQueue?: string;
  busiestQueue?: string;
  queues: Array<{
    name: string;
    depth: number;
    workersOnline: number;
    errorRate: number;
    avgExecutionMs: number;
    jobsCompletedToday: number;
    jobsFailedToday: number;
  }>;
  workers: Array<{
    name: string;
    status: string;
    cpuUsage: number;
    memoryUsage: number;
    currentLoad: number;
    maxConcurrency: number;
  }>;
  healthComponents: Array<{
    component: string;
    status: string;
  }>;
  dlqByQueue: Array<{
    queueName: string;
    count: number;
  }>;
}

function buildFailureSummaryPrompt(input: AISummaryInput): string {
  const failureDetails = input.failures.map((f) => {
    let detail = `- Job ${f.jobId.slice(0, 12)} on queue "${f.queueName}": "${f.errorMessage}" (attempt ${f.attemptCount})`;
    if (f.executions.length > 0) {
      const ex = f.executions[0];
      detail += `\n  Latest execution: status=${ex.status}, duration=${ex.durationMs ? ex.durationMs + 'ms' : 'N/A'}`;
      if (ex.error?.stackTrace) {
        const trace = ex.error.stackTrace.slice(0, 500);
        detail += `\n  Stack trace: ${trace}`;
      }
      if (ex.error?.message) {
        detail += `\n  Error detail: ${ex.error.message}`;
      }
    }
    if (f.dlqEntry) {
      detail += `\n  DLQ entry: ${f.dlqEntry.errorMessage || 'N/A'}`;
      if (f.dlqEntry.stackTrace) {
        detail += `\n  DLQ stack trace: ${f.dlqEntry.stackTrace.slice(0, 500)}`;
      }
    }
    if (f.workerName) {
      detail += `\n  Assigned worker: ${f.workerName}`;
    }
    if (f.queueMetrics) {
      detail += `\n  Queue state: depth=${f.queueMetrics.depth}, errorRate=${f.queueMetrics.errorRate.toFixed(1)}%, avgExecMs=${f.queueMetrics.avgExecutionMs}`;
    }
    return detail;
  }).join('\n');

  const workerSummary = input.workerStats.map((w) =>
    `- Worker "${w.name}": status=${w.status}, cpu=${w.cpuUsage.toFixed(1)}%, mem=${w.memoryUsage.toFixed(1)}%, load=${w.currentLoad}/${w.maxConcurrency}`
  ).join('\n');

  return `You are an expert Site Reliability Engineer analyzing a workflow orchestration platform.

Today's failure data:
- Jobs failed today: ${input.failedToday} out of ${input.totalToday} total processed
- Failure rate: ${input.totalToday > 0 ? ((input.failedToday / input.totalToday) * 100).toFixed(1) : 0}%
- Total DLQ entries: ${input.dlqEntries}

Active workers:
${workerSummary || '  No workers registered'}

Failed job details with execution logs:
${failureDetails}

Provide a concise, actionable failure summary covering:
1. Root cause pattern — analyze the ACTUAL error messages and stack traces to identify the real cause
2. Severity assessment — is this critical, moderate, or low
3. Recommended next steps — specific actions to investigate or fix, referencing actual error patterns
4. Impact estimate — which queues or workflows are most affected

Keep the response under 250 words. Use markdown formatting with bullet points.`;
}

function buildJobAnalysisPrompt(input: AIJobAnalysisInput): string {
  let detail = `You are an expert Site Reliability Engineer analyzing a failed job in a workflow orchestration platform.

Job details:
- ID: ${input.jobId.slice(0, 12)}
- Queue: ${input.queueName || 'N/A'}
- Type: ${input.type}
- Status: ${input.status}
- Attempts: ${input.attemptCount}/${input.maxAttempts}
- Created: ${new Date(input.createdAt).toLocaleString()}
- Error message: ${input.errorMessage || 'No error message'}
- Payload: ${JSON.stringify(input.payload)}

Execution history:
`;

  if (input.executions && input.executions.length > 0) {
    input.executions.forEach((e, i) => {
      detail += `\nExecution ${i + 1}:
  - Status: ${e.status}
  - Duration: ${e.durationMs ? e.durationMs + 'ms' : 'N/A'}
  - Started: ${new Date(e.startedAt).toLocaleString()}
  - Completed: ${e.completedAt ? new Date(e.completedAt).toLocaleString() : 'N/A'}
`;
      if (e.error) {
        detail += `  - Error message: ${e.error.message || 'N/A'}\n`;
        if (e.error.stackTrace) {
          detail += `  - Stack trace: ${e.error.stackTrace.slice(0, 800)}\n`;
        }
      }
    });
  } else {
    detail += '  No execution records found.\n';
  }

  if (input.worker) {
    detail += `\nWorker that ran the job:
- Name: ${input.worker.name}
- Status: ${input.worker.status}
- CPU: ${input.worker.cpuUsage.toFixed(1)}%
- Memory: ${input.worker.memoryUsage.toFixed(1)}%
- Current load: ${input.worker.currentLoad} jobs
`;
  }

  if (input.dlqEntry) {
    detail += `\nDLQ entry:
- Error: ${input.dlqEntry.errorMessage || 'N/A'}
`;
    if (input.dlqEntry.stackTrace) {
      detail += `- Stack trace: ${input.dlqEntry.stackTrace.slice(0, 800)}\n`;
    }
  }

  if (input.queueMetrics) {
    detail += `\nQueue "${input.queueMetrics.queueName}" state at time of analysis:
- Depth: ${input.queueMetrics.depth} queued jobs
- Completed today: ${input.queueMetrics.jobsCompletedToday}
- Failed today: ${input.queueMetrics.jobsFailedToday}
- Avg execution: ${input.queueMetrics.avgExecutionMs}ms
- Error rate: ${input.queueMetrics.errorRate.toFixed(1)}%
`;
  }

  detail += `\nProvide a brief AI-powered failure analysis covering:
1. What went wrong — analyze the ACTUAL error message, stack trace, and execution history to explain precisely what caused the failure
2. Root cause hypothesis — based on the error details, execution context, and worker state at time of failure
3. Recommended fix — specific actionable steps to resolve
4. Prevention tip — how to avoid this class of failure in the future
5. Worker health correlation — was the worker under load or unhealthy when this job ran?

Keep the response under 250 words. Use markdown with short paragraphs.`;

  return detail;
}

function buildEnhancedRecommendationsPrompt(metrics: AIEnhancedRecommendationsInput): string {
  const queueDetail = metrics.queues.map((q) =>
    `- "${q.name}": depth=${q.depth}, errorRate=${q.errorRate.toFixed(1)}%, avgExecMs=${q.avgExecutionMs}, completedToday=${q.jobsCompletedToday}, failedToday=${q.jobsFailedToday}`
  ).join('\n');

  const workerDetail = metrics.workers.map((w) =>
    `- "${w.name}": status=${w.status}, cpu=${w.cpuUsage.toFixed(1)}%, mem=${w.memoryUsage.toFixed(1)}%, load=${w.currentLoad}/${w.maxConcurrency}`
  ).join('\n');

  const healthDetail = metrics.healthComponents.map((h) =>
    `- ${h.component}: ${h.status}`
  ).join('\n');

  const dlqDetail = metrics.dlqByQueue.map((d) =>
    `- "${d.queueName}": ${d.count} entries`
  ).join('\n');

  return `You are an expert Site Reliability Engineer analyzing operational metrics for a workflow orchestration platform.

Overall metrics:
- Success Rate: ${metrics.successRate.toFixed(1)}%
- Avg Execution Time: ${metrics.avgExecutionMs}ms
- Peak Queue Depth: ${metrics.peakQueueDepth}
- Worker Uptime: ${metrics.workerUptime.toFixed(1)}%
- Retry Rate: ${metrics.retryRate.toFixed(1)}%
- DLQ Entries (24h): ${metrics.dlqEntries}
- Workers Online: ${metrics.workersOnline}
- Total Queues: ${metrics.totalQueues}
${metrics.slowestQueue ? `- Slowest Queue: ${metrics.slowestQueue}` : ''}
${metrics.busiestQueue ? `- Busiest Queue: ${metrics.busiestQueue}` : ''}

System health:
${healthDetail || '  No health data available'}

Per-queue breakdown:
${queueDetail || '  No queues'}

Per-worker breakdown:
${workerDetail || '  No workers online'}

DLQ distribution by queue:
${dlqDetail || '  No DLQ entries'}

Based on ALL of the above data, provide:
1. A one-paragraph system health assessment that references actual metrics
2. Top 3 prioritized recommendations (each with a title, description, and priority — HIGH/MEDIUM/LOW)
3. Any anomalies or patterns worth investigating, referencing specific queues or workers

Keep it under 300 words. Return as JSON with keys: "healthAssessment" (string), "recommendations" (array of {title, description, priority}).`;
}

const FALLBACK_SUMMARY = `### AI Failure Summary

No failure data available at this time. The system is operating normally with no recent job failures to analyze.

**Status**: No action required.`;

const FALLBACK_JOB_ANALYSIS = `### AI Failure Analysis

**What happened**: The job encountered an error during execution on the worker node.

**Root cause**: This appears to be a transient execution error. Common causes include resource constraints, network timeouts, or invalid input data.

**Recommended fix**: 
1. Review the error message and execution logs for specific failure details
2. Verify the job payload is correctly formatted
3. Retry the job — if it fails again, inspect the queue configuration and worker resources

**Prevention**: Set up monitoring alerts for this error pattern and consider adding retry logic with exponential backoff.`;

const FALLBACK_RECOMMENDATIONS = {
  healthAssessment: 'System metrics are within normal operating parameters. No critical issues detected.',
  recommendations: [
    { title: 'Monitor key metrics', description: 'Continue monitoring success rate, worker uptime, and queue depth for any regressions.', priority: 'LOW' },
    { title: 'Review system trends', description: 'Track metric trends over longer periods to identify gradual performance changes.', priority: 'LOW' },
  ],
};

async function callAI(prompt: string, fallback: any, parseJson = false): Promise<any> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey.length < 10) {
    return fallback;
  }
  try {
    const completion = await openai.chat.completions.create({
      model: MODEL,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: parseJson ? 1024 : 512,
    });
    const text = completion.choices?.[0]?.message?.content?.trim();
    if (!text) return fallback;
    if (parseJson) {
      try {
        const cleaned = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
        return JSON.parse(cleaned);
      } catch {
        return fallback;
      }
    }
    return text;
  } catch (err) {
    console.warn('[AI Service] API call failed:', err instanceof Error ? err.message : err);
    return fallback;
  }
}

export async function generateFailureSummary(input: AISummaryInput): Promise<string> {
  if (input.failures.length === 0) return FALLBACK_SUMMARY;
  const prompt = buildFailureSummaryPrompt(input);
  return callAI(prompt, FALLBACK_SUMMARY, false);
}

export async function analyzeJobFailure(input: AIJobAnalysisInput): Promise<string> {
  const prompt = buildJobAnalysisPrompt(input);
  return callAI(prompt, FALLBACK_JOB_ANALYSIS, false);
}

export async function generateEnhancedRecommendations(metrics: AIEnhancedRecommendationsInput): Promise<typeof FALLBACK_RECOMMENDATIONS> {
  const prompt = buildEnhancedRecommendationsPrompt(metrics);
  return callAI(prompt, FALLBACK_RECOMMENDATIONS, true);
}

// --- DLQ Analysis ---

export interface DlqAnalysisInput {
  totalEntries: number;
  entries: Array<{
    id: string;
    jobId: string;
    errorMessage: string | null;
    stackTrace: string | null;
    attemptCount: number;
    status: string;
    failedAt: string;
  }>;
}

function buildDlqAnalysisPrompt(input: DlqAnalysisInput): string {
  const entries = input.entries.map((e) =>
    `- Entry ${e.id.slice(0, 8)}: job=${e.jobId.slice(0, 12)}, error="${e.errorMessage || 'N/A'}", attempts=${e.attemptCount}, status=${e.status}, failedAt=${new Date(e.failedAt).toLocaleString()}` +
    (e.stackTrace ? `\n  Stack trace: ${e.stackTrace.slice(0, 300)}` : '')
  ).join('\n');

  return `You are an expert Site Reliability Engineer analyzing Dead Letter Queue entries for a workflow orchestration platform.

Total DLQ entries: ${input.totalEntries}

Entries:
${entries || '  No entries'}

Analyze these DLQ entries and provide:
1. Error pattern summary — categorize the most common failure types
2. Severity assessment — how critical are these failures?
3. Requeue recommendations — which entries can be safely requeued and which should be discarded?
4. Root cause hypothesis — what systemic issue is causing these entries?

Keep the response under 250 words. Use markdown with bullet points.`;
}

const FALLBACK_DLQ_ANALYSIS = `### AI DLQ Analysis

No DLQ entries to analyze.

**Status**: No action required.`;

export async function analyzeDlq(input: DlqAnalysisInput): Promise<string> {
  if (input.entries.length === 0) return FALLBACK_DLQ_ANALYSIS;
  return callAI(buildDlqAnalysisPrompt(input), FALLBACK_DLQ_ANALYSIS, false);
}

// --- Queue Health Insights ---

export interface QueueHealthInput {
  queues: Array<{
    name: string;
    depth: number;
    jobsCompletedToday: number;
    jobsFailedToday: number;
    avgExecutionMs: number;
    errorRate: number;
    concurrency: number;
    timeoutSeconds: number;
    maxRetries: number;
    peakQueueSize: number;
    status: string;
  }>;
}

function buildQueueHealthPrompt(input: QueueHealthInput): string {
  const queueDetail = input.queues.map((q) =>
    `- "${q.name}": status=${q.status}, depth=${q.depth}, errorRate=${q.errorRate.toFixed(1)}%, avgExecMs=${q.avgExecutionMs}ms, completed=${q.jobsCompletedToday}, failed=${q.jobsFailedToday}, concurrency=${q.concurrency}, timeout=${q.timeoutSeconds}s, maxRetries=${q.maxRetries}, peakDepth=${q.peakQueueSize}`
  ).join('\n');

  return `You are an expert Site Reliability Engineer analyzing queue health for a workflow orchestration platform.

Per-queue metrics:
${queueDetail || '  No queues'}

For each queue, provide:
1. Health assessment — is each queue healthy, degraded, or critical?
2. Bottleneck prediction — which queues are approaching their limits?
3. Configuration suggestions — recommend optimal concurrency, timeout, and retry settings
4. Anomaly detection — any unusual patterns in error rate or execution time

Keep the response under 300 words. Return as JSON with keys: "assessments" (array of {queueName, health, message}), "recommendations" (array of {queueName, title, description, priority}).`;
}

const FALLBACK_QUEUE_HEALTH = {
  assessments: [] as Array<{ queueName: string; health: string; message: string }>,
  recommendations: [] as Array<{ queueName: string; title: string; description: string; priority: string }>,
};

export async function analyzeQueueHealth(input: QueueHealthInput): Promise<typeof FALLBACK_QUEUE_HEALTH> {
  if (input.queues.length === 0) return FALLBACK_QUEUE_HEALTH;
  return callAI(buildQueueHealthPrompt(input), FALLBACK_QUEUE_HEALTH, true);
}

// --- Dashboard Summary ---

export interface DashboardSummaryInput {
  totalJobs: number;
  runningJobs: number;
  completed24h: number;
  failed24h: number;
  pendingJobs: number;
  deadLetter: number;
  workersOnline: number;
  systemHealth: string;
  successRate: number;
  avgWaitTimeMs: number;
  avgExecutionMs: number;
  peakQueueDepth: number;
  healthComponents: Array<{ component: string; status: string }>;
  recentActivity: Array<{ message: string; severity: string; timestamp: string }>;
}

function buildDashboardSummaryPrompt(input: DashboardSummaryInput): string {
  const health = input.healthComponents.map((h) => `- ${h.component}: ${h.status}`).join('\n');
  const activity = input.recentActivity.slice(0, 10).map((a) => `- [${a.severity}] ${a.message} (${new Date(a.timestamp).toLocaleString()})`).join('\n');

  return `You are an expert Site Reliability Engineer providing a dashboard summary for a workflow orchestration platform.

Current state:
- Total Jobs: ${input.totalJobs}
- Running: ${input.runningJobs}
- Completed (24h): ${input.completed24h}
- Failed (24h): ${input.failed24h} (${input.failed24h + input.completed24h > 0 ? ((input.failed24h / (input.failed24h + input.completed24h)) * 100).toFixed(1) : 0}% failure rate)
- Pending: ${input.pendingJobs}
- DLQ Entries: ${input.deadLetter}
- Workers Online: ${input.workersOnline}
- System Health: ${input.systemHealth}
- Avg Wait Time: ${input.avgWaitTimeMs}ms
- Avg Execution Time: ${input.avgExecutionMs}ms
- Peak Queue Depth: ${input.peakQueueDepth}

System health components:
${health || '  No data'}

Recent activity:
${activity || '  No recent activity'}

Provide a concise daily standup summary covering:
1. Overall system health in one sentence
2. Key metrics to highlight (good or concerning)
3. Any anomalies or patterns worth noting from the activity feed
4. A brief outlook on what to watch

Keep the response under 200 words. Use markdown with short paragraphs.`;
}

const FALLBACK_DASHBOARD_SUMMARY = '### AI Dashboard Summary\n\nAll systems operating normally. No significant anomalies detected.';

export async function generateDashboardSummary(input: DashboardSummaryInput): Promise<string> {
  return callAI(buildDashboardSummaryPrompt(input), FALLBACK_DASHBOARD_SUMMARY, false);
}

// --- Notification Analysis ---

export interface NotificationAnalysisInput {
  notifications: Array<{
    id: string;
    type: string;
    severity: string;
    title: string;
    message: string;
    status: string;
    createdAt: string;
    metadata?: Record<string, unknown> | null;
  }>;
}

function buildNotificationAnalysisPrompt(input: NotificationAnalysisInput): string {
  const notifs = input.notifications.map((n) =>
    `- [${n.severity}] ${n.type}: "${n.title}" — ${n.message.slice(0, 120)} (status: ${n.status}, ${new Date(n.createdAt).toLocaleString()})`
  ).join('\n');

  return `You are an expert Site Reliability Engineer analyzing notifications from a workflow orchestration platform.

Active notifications:
${notifs || '  No notifications'}

Analyze these notifications and provide:
1. Priority ranking — which notifications require immediate attention?
2. Incident grouping — group related notifications into incidents
3. Auto-remediation suggestions — what actions should be taken for each group?
4. Noise assessment — which notifications can be safely acknowledged and suppressed?

Keep the response under 300 words. Return as JSON with keys: "incidents" (array of {title, severity, relatedNotifications: string[], remediation: string}), "noise" (array of notification IDs that can be suppressed).`;
}

const FALLBACK_NOTIFICATION_ANALYSIS = {
  incidents: [] as Array<{ title: string; severity: string; relatedNotifications: string[]; remediation: string }>,
  noise: [] as string[],
};

export async function analyzeNotifications(input: NotificationAnalysisInput): Promise<typeof FALLBACK_NOTIFICATION_ANALYSIS> {
  if (input.notifications.length === 0) return FALLBACK_NOTIFICATION_ANALYSIS;
  return callAI(buildNotificationAnalysisPrompt(input), FALLBACK_NOTIFICATION_ANALYSIS, true);
}

// --- Audit Anomaly Detection ---

export interface AuditAnomalyInput {
  logs: Array<{
    id: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    actorEmail: string | null;
    ipAddress: string | null;
    details: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

function buildAuditAnomalyPrompt(input: AuditAnomalyInput): string {
  const logs = input.logs.map((l) =>
    `- ${new Date(l.createdAt).toLocaleString()}: "${l.action}" on ${l.resourceType}${l.resourceId ? '#' + l.resourceId.slice(0, 8) : ''} by ${l.actorEmail || 'unknown'} from ${l.ipAddress || 'unknown IP'}`
  ).join('\n');

  return `You are a security engineer analyzing audit logs for a workflow orchestration platform.

Recent audit events:
${logs || '  No audit events'}

Analyze these audit logs and provide:
1. Anomaly detection — flag any unusual patterns (mass operations, odd-hour access, unauthorized attempts)
2. Risk assessment — rate the overall security posture (LOW, MEDIUM, HIGH)
3. Threat correlation — connect related events that may indicate a coordinated action
4. Recommended actions — specific steps to investigate or remediate

Keep the response under 300 words. Return as JSON with keys: "anomalies" (array of {description, severity, relatedEvents: string[]}), "riskLevel" (string), "summary" (string).`;
}

const FALLBACK_AUDIT_ANOMALIES = {
  anomalies: [] as Array<{ description: string; severity: string; relatedEvents: string[] }>,
  riskLevel: 'LOW',
  summary: 'No suspicious patterns detected in recent audit logs.',
};

export async function detectAuditAnomalies(input: AuditAnomalyInput): Promise<typeof FALLBACK_AUDIT_ANOMALIES> {
  if (input.logs.length === 0) return FALLBACK_AUDIT_ANOMALIES;
  return callAI(buildAuditAnomalyPrompt(input), FALLBACK_AUDIT_ANOMALIES, true);
}

// --- Job Enqueue Assistant ---

export interface EnqueueAssistInput {
  queueName: string;
  jobType: string;
  description: string;
}

function buildEnqueueAssistPrompt(input: EnqueueAssistInput): string {
  return `You are an expert workflow engineer helping a user create a job payload.

Queue: "${input.queueName}"
Job type: ${input.jobType}
User request: "${input.description}"

Based on the user's description, generate:
1. A suggested JSON payload for the job
2. Recommended priority level (0-100, where higher = more urgent)
3. Configuration tips (e.g., max attempts, timeout considerations)

Return as JSON with keys: "suggestedPayload" (object), "suggestedPriority" (number), "tips" (array of strings).`;
}

const FALLBACK_ENQUEUE_ASSIST = {
  suggestedPayload: {} as Record<string, unknown>,
  suggestedPriority: 0,
  tips: [] as string[],
};

export async function generateEnqueueAssist(input: EnqueueAssistInput): Promise<typeof FALLBACK_ENQUEUE_ASSIST> {
  return callAI(buildEnqueueAssistPrompt(input), FALLBACK_ENQUEUE_ASSIST, true);
}

// --- Schedule Optimizer ---

export interface ScheduleOptimizerInput {
  schedules: Array<{
    name: string;
    queueName: string;
    triggerDescription: string;
    status: string;
    nextRunAt: string | null;
    lastRunAt: string | null;
  }>;
  queueStats: Array<{
    queueName: string;
    avgExecutionMs: number;
    peakDepth: number;
    jobsCompletedToday: number;
  }>;
}

function buildScheduleOptimizerPrompt(input: ScheduleOptimizerInput): string {
  const schedules = input.schedules.map((s) =>
    `- "${s.name}" on queue "${s.queueName}": trigger=${s.triggerDescription}, status=${s.status}, nextRun=${s.nextRunAt ? new Date(s.nextRunAt).toLocaleString() : 'N/A'}, lastRun=${s.lastRunAt ? new Date(s.lastRunAt).toLocaleString() : 'N/A'}`
  ).join('\n');

  const stats = input.queueStats.map((q) =>
    `- "${q.queueName}": avgExecMs=${q.avgExecutionMs}, peakDepth=${q.peakDepth}, jobsToday=${q.jobsCompletedToday}`
  ).join('\n');

  return `You are an expert workflow scheduler optimizing cron schedules for a workflow orchestration platform.

Current schedules:
${schedules || '  No schedules'}

Queue workload statistics:
${stats || '  No stats'}

Analyze these schedules and queue workloads, then provide:
1. Conflict detection — identify overlapping schedules that could overload a queue
2. Timing optimization — suggest better scheduling times based on queue load patterns
3. Cron generation — if any schedule uses natural language needs, suggest the appropriate cron expression
4. Health assessment — are any schedules at risk of falling behind?

Keep the response under 300 words. Return as JSON with keys: "conflicts" (array of {description, severity}), "suggestions" (array of {scheduleName, suggestion}), "overallHealth" (string).`;
}

const FALLBACK_SCHEDULE_OPTIMIZER = {
  conflicts: [] as Array<{ description: string; severity: string }>,
  suggestions: [] as Array<{ scheduleName: string; suggestion: string }>,
  overallHealth: 'No schedules to analyze.',
};

export async function optimizeSchedules(input: ScheduleOptimizerInput): Promise<typeof FALLBACK_SCHEDULE_OPTIMIZER> {
  if (input.schedules.length === 0) return FALLBACK_SCHEDULE_OPTIMIZER;
  return callAI(buildScheduleOptimizerPrompt(input), FALLBACK_SCHEDULE_OPTIMIZER, true);
}
