/**
 * FlowForge WebSocket Broker — mini-service on port 3003.
 *
 * Implements /ws/dashboard, /ws/jobs, /ws/workers, /ws/notifications.
 * Authenticates with the same JWT used by REST APIs.
 *
 * The broker is stateless — it does not touch the database. It only:
 *   1. Accepts JWT-authenticated client connections.
 *   2. Exposes an internal HTTP endpoint that other API routes call to broadcast events.
 *   3. Fans out events to subscribed clients.
 *
 * Per the spec (NFR-P05): WebSocket event delivery latency < 100ms.
 */
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';

const PORT = 3003;
const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'flowforge-dev-access-secret-change-in-prod';
const ISSUER = 'flowforge.io';
const AUDIENCE = 'flowforge-api';
const BROADCAST_TOKEN = process.env.WS_BROADCAST_TOKEN || 'flowforge-internal-broadcast';

interface ClientSession {
  userId: string;
  email: string;
  orgId?: string;
  rooms: Set<string>;
}

const sessions = new Map<string, ClientSession>();
const userConnectionCount = new Map<string, number>(); // NFR: max 5 per user
const MAX_CONN_PER_USER = 5;

const httpServer = createServer((req, res) => {
  // Internal broadcast endpoint — called by API routes via HTTP POST.
  if (req.method === 'POST' && req.url === '/broadcast') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        const authHeader = req.headers.authorization || '';
        const token = authHeader.match(/^Bearer\s+(.+)$/i)?.[1];
        if (token !== BROADCAST_TOKEN) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid broadcast token' }));
          return;
        }
        const payload = JSON.parse(body) as {
          event: string;
          data: unknown;
          room?: string;       // optional: org-scoped room
          namespace?: string;  // 'dashboard' | 'jobs' | 'workers' | 'notifications'
        };
        const targetNs = payload.namespace || 'dashboard';
        const ns = io.of(`/${targetNs}`);
        if (payload.room) {
          ns.to(payload.room).emit(payload.event, payload.data);
        } else {
          ns.emit(payload.event, payload.data);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, recipients: ns.sockets.size }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad request', details: String(err) }));
      }
    });
    return;
  }
  // Health check
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', connections: sessions.size }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling'],
});

function authenticateSocket(token: string): { userId: string; email: string; orgId?: string } | null {
  try {
    const decoded = jwt.verify(token, ACCESS_SECRET, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256'],
    }) as { sub: string; email: string; orgId?: string; type: string };
    if (decoded.type !== 'access') return null;
    return { userId: decoded.sub, email: decoded.email, orgId: decoded.orgId };
  } catch {
    return null;
  }
}

function setupNamespace(name: string) {
  const ns = io.of(`/${name}`);
  ns.use((socket: Socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Missing auth token'));
    }
    const auth = authenticateSocket(token);
    if (!auth) {
      return next(new Error('Invalid auth token'));
    }
    const count = userConnectionCount.get(auth.userId) || 0;
    if (count >= MAX_CONN_PER_USER) {
      return next(new Error('Max concurrent connections exceeded'));
    }
    socket.data.userId = auth.userId;
    socket.data.email = auth.email;
    socket.data.orgId = auth.orgId;
    next();
  });

  ns.on('connection', (socket: Socket) => {
    const userId = socket.data.userId as string;
    const orgId = socket.data.orgId as string | undefined;
    sessions.set(socket.id, { userId, email: socket.data.email, orgId, rooms: new Set() });
    userConnectionCount.set(userId, (userConnectionCount.get(userId) || 0) + 1);

    // Join organization-scoped room automatically
    if (orgId) {
      socket.join(`org:${orgId}`);
      sessions.get(socket.id)?.rooms.add(`org:${orgId}`);
    }

    socket.on('subscribe', (room: string) => {
      // Allow subscribing to any room prefixed with org:{id}:
      if (orgId && room.startsWith(`org:${orgId}:`)) {
        socket.join(room);
        sessions.get(socket.id)?.rooms.add(room);
      }
    });

    socket.on('unsubscribe', (room: string) => {
      socket.leave(room);
      sessions.get(socket.id)?.rooms.delete(room);
    });

    // Heartbeat / ping from client (every 30s)
    socket.on('ping', (cb: () => void) => {
      if (typeof cb === 'function') cb();
    });

    socket.on('disconnect', () => {
      sessions.delete(socket.id);
      const c = (userConnectionCount.get(userId) || 1) - 1;
      if (c <= 0) userConnectionCount.delete(userId);
      else userConnectionCount.set(userId, c);
    });
  });
}

['dashboard', 'jobs', 'workers', 'notifications'].forEach(setupNamespace);

httpServer.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`[flowforge-ws] listening on :${PORT}`);
});

// Graceful shutdown
const shutdown = (sig: string) => {
  // eslint-disable-next-line no-console
  console.log(`[flowforge-ws] ${sig} received, shutting down`);
  io.close(() => httpServer.close(() => process.exit(0)));
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
