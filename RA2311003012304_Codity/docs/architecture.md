# FlowForge Architecture

> **Version:** 2.0 Enterprise  
> **Last updated:** July 2026

---

## High-Level Architecture

FlowForge adopts a **modular monolith** architecture with clearly defined internal service boundaries. The application is deployed as a single Next.js server process, with a separate lightweight WebSocket broker for real-time communications.

```
┌─────────────────────────────────────────────────────────────┐
│                     CLIENT (Browser)                        │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  React SPA (Next.js SSR + Client Components)         │   │
│  │  - Mission Control Dashboard                         │   │
│  │  - Queue Intelligence                                │   │
│  │  - Worker Command Center                             │   │
│  │  - Execution Monitor                                 │   │
│  │  - AI Insights                                       │   │
│  │  - Audit & Compliance                                │   │
│  └──────────┬──────────────────────────┬────────────────┘   │
│             │ HTTPS (REST)             │ WSS (WebSocket)    │
└─────────────┼──────────────────────────┼────────────────────┘
              │                          │
              ▼                          ▼
┌─────────────────────────┐  ┌──────────────────────────────┐
│  NEXT.JS API SERVER     │  │  WEBSOCKET BROKER           │
│  (Port 3000)            │  │  (Port 3003 — Socket.IO)    │
│                         │  │                              │
│  ┌───────────────────┐  │  │  Namespaces:                 │
│  │ API Routes (/v1)  │  │  │  /dashboard /jobs            │
│  │ - Auth            │──┼──│  /workers /notifications     │
│  │ - Organization    │  │  │                              │
│  │ - Project         │  │  │  Internal broadcast endpoint │
│  │ - Queue           │  │  │  POST /broadcast             │
│  │ - Job             │  │  └──────────────────────────────┘
│  │ - Worker          │  │
│  │ - Schedule        │  │
│  │ - Dashboard       │  │
│  │ - Audit           │  │
│  │ - Notification    │  │
│  │ - Insights        │  │
│  │ - DLQ             │  │
│  └───────────────────┘  │
│                         │
│  ┌───────────────────┐  │
│  │ Background Tasks  │  │
│  │ - Worker Monitor  │  │
│  │ - Scheduler       │  │
│  │ - In-Process      │  │
│  │   Workers (×3)    │  │
│  └───────────────────┘  │
│                         │
│  ┌───────────────────┐  │
│  │ Service Layer     │  │
│  │ - Auth Service    │  │
│  │ - Queue Service   │  │
│  │ - Job Service     │  │
│  │ - Retry Engine    │  │
│  │ - AI Insights     │  │
│  └───────────────────┘  │
│                         │
│  ┌───────────────────┐  │
│  │ Data Access       │  │
│  │ (Prisma ORM)      │  │
│  └────────┬──────────┘  │
└───────────┼──────────────┘
            │
            ▼
   ┌────────────────┐
   │   SQLite /     │
   │  PostgreSQL    │
   │  (15 tables)   │
   └────────────────┘
```

---

## Architectural Layers

| Layer | Description | Technologies |
|---|---|---|
| **Presentation** | React SPA serving the dashboard and management interfaces with WebSocket real-time updates | Next.js, React 19, Tailwind CSS, shadcn/ui |
| **API Gateway** | REST API endpoints under `/api/v1/` with authentication, validation, rate limiting, and versioning | Next.js Route Handlers, Zod, JWT |
| **Service** | Core business logic organized into domain services with clear responsibility boundaries | TypeScript modules, 14 service modules |
| **Data Access** | ORM-based persistence layer with query optimization and connection pooling | Prisma 6 ORM |
| **Infrastructure** | External integrations including database, WebSocket broker, and notification channels | SQLite/PostgreSQL, Socket.IO |

---

## Core Services

| Service | Responsibility | Key Files |
|---|---|---|
| **Authentication** | JWT management, user authentication, session handling, token rotation | `src/lib/auth/` |
| **Organization** | Tenant management, member administration, RBAC enforcement | `src/app/api/v1/organizations/` |
| **Project** | Project lifecycle management, configuration, environment isolation | `src/app/api/v1/projects/` |
| **Queue** | Queue CRUD, configuration, pause/resume, metrics aggregation | `src/app/api/v1/queues/`, `src/lib/queue/` |
| **Job** | Job lifecycle management, enqueue operations, status tracking, execution history | `src/app/api/v1/jobs/`, `src/lib/job/` |
| **Worker** | Worker registration, heartbeat monitoring, job claiming, capacity management | `src/app/api/v1/workers/`, `src/lib/worker/` |
| **Scheduler** | Cron scheduling, delayed job dispatch, timezone handling, leader election | `src/app/api/v1/schedules/`, `src/lib/scheduler/` |
| **Retry** | Retry policy evaluation, backoff calculation, DLQ routing | `src/lib/retry/` |
| **Dashboard** | KPI aggregation, chart data preparation, real-time metrics streaming | `src/app/api/v1/dashboard/`, `src/lib/dashboard/` |
| **Audit** | Comprehensive event logging with IP, browser, correlation ID tracking | `src/app/api/v1/audit/`, `src/lib/audit/` |
| **Notification** | Alert management, multi-channel delivery, escalation workflows | `src/app/api/v1/notifications/`, `src/lib/notification/` |
| **AI Insights** | Calculated operational summaries, performance rankings, bottleneck detection | `src/app/api/v1/insights/`, `src/lib/ai/` |

---

## Communication Patterns

| Pattern | Mechanism | Use Case |
|---|---|---|
| **Synchronous** | REST API (Next.js Route Handlers) | CRUD operations, queries |
| **Asynchronous** | Database-backed job queue | Worker job claiming & execution |
| **Event-Driven** | Application events → WebSocket broadcast | Real-time dashboard updates |
| **Internal** | In-process function calls | Worker monitor, scheduler dispatcher |

---

## Background Services

Three background services run inside the Next.js server process (when `ENABLE_BACKGROUND_TASKS=1`):

### 1. Worker Monitor (`src/lib/worker/monitor.ts`)
- Scans for stale heartbeats every 60 seconds
- Marks workers OFFLINE after 90 seconds of missed heartbeats
- Reclaims orphaned jobs from dead workers
- Broadcasts `worker.offline` events via WebSocket

### 2. Scheduler (`src/lib/scheduler/service.ts`)
- Polls for due schedules every 10 seconds
- Supports cron, one-time, and interval schedules
- Timezone-aware with DST handling
- Misfire detection and skip logic (60-second threshold)

### 3. In-Process Workers (`src/lib/worker/in-process.ts`)
- 3 worker instances registered in the database
- Poll for QUEUED jobs every 1 second (staggered)
- Execute jobs via shared handler registry
- Handle retry with exponential backoff and DLQ routing
- Report heartbeats every 30 seconds

---

## Data Flow: Job Lifecycle

```
1. Client POST /api/v1/jobs ──► Auth validate JWT
                                     │
                                     ▼
2. API validates queue exists ──► Queue module
                                     │
                                     ▼
3. API creates job ──► INSERT INTO jobs (status=QUEUED)
                                     │
                          ┌──────────┼──────────┐
                          ▼          ▼          ▼
                     WebSocket    Audit      Response
                     broadcast    log         to client
                     job.created
                          │
                          ▼
4. Worker POST /api/v1/jobs/claim ──► SELECT FOR UPDATE SKIP LOCKED
                                          │
                                          ▼
5. Worker claims job ──► UPDATE status=CLAIMED
                          │
                          ▼
6. Worker PATCH /api/v1/jobs/:id/status ──► status=RUNNING
                          │
                          ▼
7. Worker executes job handler
                          │
              ┌───────────┴───────────┐
              ▼                       ▼
         SUCCESS                  FAILURE
              │                       │
              ▼                       ▼
     status=COMPLETED         Evaluate retry policy
     WebSocket broadcast      │
     Queue counter++     ┌────┴────┐
                         ▼         ▼
                   Retry?       Exhausted?
                      │             │
                      ▼             ▼
               status=QUEUED   status=FAILED
               (with backoff)  ──► DLQ entry
                               WebSocket broadcast
```

---

## Directory Map

```
src/
├── app/
│   ├── api/v1/           # REST API route handlers
│   ├── login/            # Login page
│   ├── layout.tsx        # Root layout
│   ├── page.tsx          # Landing/dashboard page
│   └── globals.css       # Global styles
├── components/
│   ├── ui/               # shadcn/ui primitives (~30 components)
│   └── flowforge/        # Domain-specific components (~40+ components)
├── lib/
│   ├── auth/             # JWT, crypto, middleware
│   ├── ai/               # AI insights engine
│   ├── audit/            # Audit logging
│   ├── dashboard/        # KPI & chart computation
│   ├── insights/         # Operational insights
│   ├── job/              # Job lifecycle, state machine, handlers
│   ├── notification/     # Alert rules, multi-channel dispatch
│   ├── queue/            # Queue metrics
│   ├── retry/            # Retry engine
│   ├── scheduler/        # Cron parser, dispatch
│   ├── security/         # Rate limiting
│   ├── stores/           # Zustand stores, API client
│   ├── worker/           # In-process workers, stale monitor
│   └── ws/               # WebSocket broadcast, client hook
├── hooks/                # React hooks
└── types/                # TypeScript type definitions

prisma/
└── schema.prisma         # Database schema (15 models)

mini-services/
└── flowforge-ws/         # Standalone WebSocket broker (port 3003)

scripts/
├── seed.ts               # Demo data seeder
└── worker.ts             # Standalone worker agent

tests/                    # Test suite (6 files)