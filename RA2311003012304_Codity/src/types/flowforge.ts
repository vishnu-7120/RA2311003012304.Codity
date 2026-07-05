/**
 * Shared TypeScript types for FlowForge entities.
 */
export type JobType = 'IMMEDIATE' | 'DELAYED' | 'SCHEDULED' | 'RECURRING' | 'BATCH';
export type JobStatus = 'DRAFT' | 'QUEUED' | 'SCHEDULED' | 'CLAIMED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type WorkerStatus = 'ONLINE' | 'OFFLINE' | 'SHUTTING_DOWN';
export type QueueStatus = 'ACTIVE' | 'PAUSED';
export type RetryStrategy = 'FIXED' | 'LINEAR' | 'EXPONENTIAL';
export type NotificationSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export type NotificationStatus = 'UNREAD' | 'READ' | 'ACKNOWLEDGED';
export type UserRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export interface User {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  status: string;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  ownerId: string;
  status: string;
  settings?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  role: UserRole;
  joinedAt: string;
  user?: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>;
}

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description?: string | null;
  status: string;
  configuration?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface Queue {
  id: string;
  projectId: string;
  name: string;
  priority: number;
  concurrency: number;
  timeoutSeconds: number;
  status: QueueStatus;
  retryPolicyId?: string | null;
  maxRetries: number;
  deadLetterEnabled: boolean;
  rateLimitPerMinute: number;
  alertThresholdDepth: number;
  alertThresholdErrorRate: number;
  peakQueueSize: number;
  jobsProcessedToday: number;
  createdAt: string;
  updatedAt: string;
  metrics?: QueueMetrics;
}

export interface QueueMetrics {
  depth: number;
  saturation: number;
  throughput: number;
  latency: number;
  avgWaitTime: number;
  longestWaitingMs: number;
  peakQueueSize: number;
  jobsProcessedToday: number;
  errorRate: number;
  processingRate: number;
}

export interface Job {
  id: string;
  queueId: string;
  type: JobType;
  status: JobStatus;
  priority: number;
  payload: Record<string, unknown>;
  result?: Record<string, unknown> | null;
  errorMessage?: string | null;
  scheduledAt?: string | null;
  claimedBy?: string | null;
  claimedAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  attemptCount: number;
  maxAttempts: number;
  waitTimeMs?: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  correlationId?: string | null;
  queue?: Pick<Queue, 'id' | 'name'>;
  executions?: JobExecution[];
}

export interface JobExecution {
  id: string;
  jobId: string;
  workerId?: string | null;
  status: string;
  startedAt: string;
  completedAt?: string | null;
  durationMs?: number | null;
  output?: Record<string, unknown> | null;
  error?: Record<string, unknown> | null;
}

export interface Worker {
  id: string;
  name: string;
  hostname?: string | null;
  status: WorkerStatus;
  maxConcurrency: number;
  currentLoad: number;
  version?: string | null;
  metadata?: Record<string, unknown>;
  lastHeartbeatAt: string;
  registeredAt: string;
  cpuUsage: number;
  memoryUsage: number;
  tags?: string | null;
}

export interface ScheduledJob {
  id: string;
  queueId: string;
  name: string;
  cronExpression?: string | null;
  scheduledAt?: string | null;
  intervalMs?: number | null;
  payload: Record<string, unknown>;
  timezone: string;
  status: 'ACTIVE' | 'PAUSED' | 'DISABLED';
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RetryPolicy {
  id: string;
  name: string;
  strategy: RetryStrategy;
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  multiplier: number;
  linearIncrementMs: number;
  jitterEnabled: boolean;
}

export interface AuditLog {
  id: string;
  organizationId?: string | null;
  actorId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  browser?: string | null;
  correlationId?: string | null;
  createdAt: string;
  actor?: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'> | null;
}

export interface Notification {
  id: string;
  organizationId?: string | null;
  userId?: string | null;
  type: string;
  severity: NotificationSeverity;
  title: string;
  message: string;
  status: NotificationStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  acknowledgedAt?: string | null;
}

export interface DashboardKpi {
  totalJobs: number;
  runningJobs: number;
  completed24h: number;
  failed24h: number;
  pendingJobs: number;
  retryQueue: number;
  deadLetter: number;
  workersOnline: number;
  avgWaitTimeMs: number;
  systemHealth: 'HEALTHY' | 'DEGRADED' | 'DOWN';
}

export interface SystemHealth {
  api: 'HEALTHY' | 'DEGRADED' | 'DOWN';
  database: 'HEALTHY' | 'SLOW' | 'UNAVAILABLE';
  scheduler: 'ACTIVE' | 'STANDBY' | 'DOWN';
  workerService: 'HEALTHY' | 'DEGRADED' | 'DOWN';
  storage: 'HEALTHY' | 'WARNING' | 'CRITICAL';
  memory: 'HEALTHY' | 'WARNING' | 'CRITICAL';
  cpu: 'HEALTHY' | 'WARNING' | 'CRITICAL';
}

export interface ActivityEvent {
  id: string;
  type: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface ChartData {
  jobsOverTime: Array<{ timestamp: string; completed: number; failed: number; enqueued: number }>;
  successRate: Array<{ timestamp: string; rate: number }>;
  avgExecutionTime: Array<{ timestamp: string; avgMs: number }>;
  queueDepth: Array<{ queueId: string; queueName: string; depth: number; status: string }>;
  workerUtilization: Array<{ workerId: string; workerName: string; load: number; max: number; cpu: number; memory: number }>;
}

export interface InsightsSummary {
  date: string;
  jobsProcessed: number;
  successRate: number;
  avgExecutionMs: number;
  peakQueueDepth: number;
  workerUptime: number;
  retryRate: number;
  dlqEntries: number;
  topWorker?: { id: string; name: string; completions: number; errorRate: number };
  slowestQueue?: { id: string; name: string; avgExecutionMs: number };
  mostFailedQueue?: { id: string; name: string; failureRate: number };
  fastestQueue?: { id: string; name: string; avgWaitMs: number };
  busiestQueue?: { id: string; name: string; throughput: number };
  recommendations: Array<{ type: string; title: string; description: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' }>;
}
