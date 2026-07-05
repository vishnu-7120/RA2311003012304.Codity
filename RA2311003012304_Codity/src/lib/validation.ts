/**
 * Zod validation schemas for FlowForge DTOs.
 */
import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[a-z]/, 'Must contain a lowercase letter')
    .regex(/[0-9]/, 'Must contain a digit'),
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  organizationName: z.string().min(2, 'Organization name must be at least 2 characters').max(200).optional(),
  organizationSlug: z.string().regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, 'Slug must be lowercase alphanumeric with hyphens').optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const resetPasswordRequestSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/),
});

export const createOrganizationSchema = z.object({
  name: z.string().min(2).max(200),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/),
  description: z.string().max(2000).optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']).default('MEMBER'),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER', 'VIEWER']),
});

export const createProjectSchema = z.object({
  name: z.string().min(2).max(200),
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/),
  description: z.string().max(2000).optional(),
  configuration: z.any().optional(),
});

export const updateProjectSchema = createProjectSchema.partial();

export const createRetryPolicySchema = z.object({
  name: z.string().min(1).max(100),
  strategy: z.enum(['FIXED', 'LINEAR', 'EXPONENTIAL']).default('EXPONENTIAL'),
  maxRetries: z.number().int().min(0).max(20).default(3),
  baseDelayMs: z.number().int().min(0).default(1000),
  maxDelayMs: z.number().int().min(0).default(3600000),
  multiplier: z.number().min(1).max(10).default(2.0),
  linearIncrementMs: z.number().int().min(0).default(1000),
  jitterEnabled: z.boolean().default(true),
});

export const createQueueSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().min(1).max(100),
  priority: z.number().int().min(-100).max(100).default(0),
  concurrency: z.number().int().min(1).max(100).default(1),
  timeoutSeconds: z.number().int().min(1).max(86400).default(300),
  retryPolicyId: z.string().optional(),
  maxRetries: z.number().int().min(0).max(20).default(3),
  deadLetterEnabled: z.boolean().default(true),
  rateLimitPerMinute: z.number().int().min(0).default(0),
  alertThresholdDepth: z.number().int().min(1).default(10000),
  alertThresholdErrorRate: z.number().min(0).max(100).default(5.0),
});

export const updateQueueSchema = createQueueSchema.partial().omit({ projectId: true });

export const enqueueJobSchema = z.object({
  queueId: z.string().min(1),
  type: z.enum(['IMMEDIATE', 'DELAYED', 'SCHEDULED', 'RECURRING', 'BATCH']).default('IMMEDIATE'),
  priority: z.number().int().min(-100).max(100).default(0),
  payload: z.any().default({}),
  scheduledAt: z.string().datetime().optional(),
  cronExpression: z.string().optional(),
  maxAttempts: z.number().int().min(1).max(20).optional(),
  correlationId: z.string().optional(),
});

export const updateJobStatusSchema = z.object({
  status: z.enum(['QUEUED', 'CLAIMED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED']),
  workerId: z.string().optional(),
  result: z.any().optional(),
  errorMessage: z.string().optional(),
  stackTrace: z.string().optional(),
});

export const registerWorkerSchema = z.object({
  name: z.string().min(1).max(200),
  hostname: z.string().optional(),
  maxConcurrency: z.number().int().min(1).max(100).default(5),
  version: z.string().optional(),
  tags: z.array(z.string()).optional(),
  metadata: z.any().optional(),
});

export const heartbeatSchema = z.object({
  currentLoad: z.number().int().min(0),
  activeJobIds: z.array(z.string()).default([]),
  cpuUsage: z.number().min(0).max(100).default(0),
  memoryUsage: z.number().min(0).max(100).default(0),
});

export const claimJobSchema = z.object({
  workerId: z.string().min(1),
  queueIds: z.array(z.string()).optional(),
});

export const createScheduleSchema = z.object({
  queueId: z.string().min(1),
  name: z.string().min(1).max(200),
  cronExpression: z.string().optional(),
  scheduledAt: z.string().datetime().optional(),
  intervalMs: z.number().int().min(1000).optional(),
  payload: z.any().default({}),
  timezone: z.string().default('UTC'),
});

export const updateScheduleSchema = createScheduleSchema.partial();

export const createNotificationRuleSchema = z.object({
  type: z.string().min(1),
  severity: z.enum(['INFO', 'WARNING', 'CRITICAL']),
  threshold: z.number().optional(),
  duration: z.number().int().optional(),
  channels: z.array(z.enum(['IN_APP', 'EMAIL', 'SLACK', 'WEBHOOK'])).default(['IN_APP']),
});

export const dashboardLayoutSchema = z.object({
  name: z.string().min(1).max(100),
  configuration: z.any(),
  isDefault: z.boolean().default(false),
});

export function validate<T>(schema: z.ZodSchema<T>, data: unknown): T {
  return schema.parse(data);
}
