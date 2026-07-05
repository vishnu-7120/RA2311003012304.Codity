'use client';

/**
 * Client-side WebSocket hook. Connects to the FlowForge broker via the gateway.
 * Auto-reconnects with exponential backoff (per spec).
 */
import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/lib/stores/auth-store';

export type WsNamespace = 'dashboard' | 'jobs' | 'workers' | 'notifications';

export interface UseWsOptions {
  namespace?: WsNamespace;
  rooms?: string[];
  onEvent?: (event: string, data: unknown) => void;
}

export function useWebSocket(opts: UseWsOptions = {}) {
  const { namespace = 'dashboard', rooms = [], onEvent } = opts;
  const token = useAuthStore((s) => s.accessToken);
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (!token) return;
    // Per gateway convention: use XTransformPort query and path = /
    const socket = io('/?XTransformPort=3003', {
      path: `/${namespace}/`,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      timeout: 10000,
      auth: { token },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      rooms.forEach((r) => socket.emit('subscribe', r));
    });
    socket.on('disconnect', () => setIsConnected(false));
    socket.on('connect_error', () => setIsConnected(false));

    // Wildcard listener
    socket.onAny((event, data) => {
      handlerRef.current?.(event, data);
    });

    // Heartbeat ping every 30s
    const heartbeat = setInterval(() => {
      if (socket.connected) socket.emit('ping', () => {});
    }, 30000);

    return () => {
      clearInterval(heartbeat);
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, namespace]);

  return { socket: socketRef.current, isConnected };
}
