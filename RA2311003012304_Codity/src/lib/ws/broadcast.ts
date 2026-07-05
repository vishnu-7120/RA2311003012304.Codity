/**
 * Server-side WebSocket broadcast client.
 * API routes call this to push real-time events to dashboard clients.
 */
import { logger } from '@/lib/logger';

const WS_BROADCAST_URL = process.env.WS_BROADCAST_URL || 'http://localhost:3003/broadcast';
const WS_BROADCAST_TOKEN = process.env.WS_BROADCAST_TOKEN || 'flowforge-internal-broadcast';

export type WsNamespace = 'dashboard' | 'jobs' | 'workers' | 'notifications';

export interface BroadcastParams {
  event: string;
  data: unknown;
  room?: string;
  namespace?: WsNamespace;
}

/**
 * Fire-and-forget broadcast. Failures are logged but do not break the request.
 */
export async function broadcast(p: BroadcastParams): Promise<void> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    await fetch(WS_BROADCAST_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${WS_BROADCAST_TOKEN}`,
      },
      body: JSON.stringify({
        event: p.event,
        data: p.data,
        room: p.room,
        namespace: p.namespace || 'dashboard',
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch (err) {
    logger.warn('WS broadcast failed', {
      event: p.event,
      namespace: p.namespace,
      room: p.room,
      error: err instanceof Error ? err.message : String(err),
    }, 'ws_broadcast_failed');
  }
}
