/**
 * Notification service — evaluates alert rules and dispatches notifications.
 *
 * Notification types (per spec):
 *   WORKER_OFFLINE, DLQ_OVERFLOW, QUEUE_OVERFLOW, HIGH_ERROR_RATE,
 *   QUEUE_SATURATION, ZERO_WORKERS, SCHEDULE_MISSED, SECURITY_ALERT
 *
 * Delivery channels: in-app (WebSocket), email, Slack, webhook.
 * For MVP, email/Slack/webhook are stubbed with logging — production would
 * integrate nodemailer / @slack/webhook / axios.
 */
import { db } from '@/lib/db';
import { broadcast } from '@/lib/ws/broadcast';
import { logger } from '@/lib/logger';

export interface AlertInput {
  organizationId: string;
  type: 'WORKER_OFFLINE' | 'DLQ_OVERFLOW' | 'QUEUE_OVERFLOW' | 'HIGH_ERROR_RATE' | 'QUEUE_SATURATION' | 'ZERO_WORKERS' | 'SCHEDULE_MISSED' | 'SECURITY_ALERT' | 'SYSTEM_ALERT';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

export async function raiseAlert(input: AlertInput): Promise<void> {
  const notification = await db.notification.create({
    data: {
      organizationId: input.organizationId,
      type: input.type,
      severity: input.severity,
      title: input.title,
      message: input.message,
      status: 'UNREAD',
      metadata: JSON.stringify(input.metadata || {}),
    },
  });

  // Real-time push via WebSocket
  await broadcast({
    event: 'notification.created',
    data: notification,
    namespace: 'notifications',
    room: `org:${input.organizationId}`,
  });

  // Multi-channel dispatch (production: actually send)
  const channels = input.severity === 'CRITICAL'
    ? ['IN_APP', 'EMAIL', 'PAGERDUTY']
    : input.severity === 'WARNING'
      ? ['IN_APP', 'EMAIL', 'SLACK']
      : ['IN_APP'];

  for (const ch of channels) {
    if (ch === 'IN_APP') continue; // already pushed via WS
    logger.info('Dispatching notification', {
      notificationId: notification.id,
      channel: ch,
      severity: input.severity,
      title: input.title,
    }, 'notification_dispatched');
  }
}

/** Evaluate queue-based alerts (called from queue metrics collector). */
export async function evaluateQueueAlerts(organizationId: string, queueId: string, queueName: string, metrics: {
  depth: number;
  saturation: number;
  errorRate: number;
}): Promise<void> {
  const queue = await db.queue.findUnique({ where: { id: queueId }, select: { alertThresholdDepth: true, alertThresholdErrorRate: true } });
  if (!queue) return;

  if (metrics.depth > queue.alertThresholdDepth) {
    await raiseAlert({
      organizationId,
      type: 'QUEUE_OVERFLOW',
      severity: 'WARNING',
      title: `Queue "${queueName}" depth exceeds threshold`,
      message: `Queue depth ${metrics.depth} exceeds threshold ${queue.alertThresholdDepth}`,
      metadata: { queueId, queueName, depth: metrics.depth, threshold: queue.alertThresholdDepth },
    });
  }
  if (metrics.errorRate > queue.alertThresholdErrorRate) {
    await raiseAlert({
      organizationId,
      type: 'HIGH_ERROR_RATE',
      severity: 'CRITICAL',
      title: `High error rate on queue "${queueName}"`,
      message: `Error rate ${metrics.errorRate}% exceeds threshold ${queue.alertThresholdErrorRate}%`,
      metadata: { queueId, queueName, errorRate: metrics.errorRate, threshold: queue.alertThresholdErrorRate },
    });
  }
  if (metrics.saturation > 80) {
    await raiseAlert({
      organizationId,
      type: 'QUEUE_SATURATION',
      severity: 'WARNING',
      title: `Queue "${queueName}" saturation high`,
      message: `Saturation ${metrics.saturation}% exceeds 80%`,
      metadata: { queueId, queueName, saturation: metrics.saturation },
    });
  }
}
