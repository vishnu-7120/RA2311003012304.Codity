# FlowForge Design Decisions

> **Version:** 2.0 Enterprise  
> **Last updated:** July 2026

---

## Overview

This document captures the major architectural and design trade-offs made during the development of FlowForge. Each decision includes the context, alternatives considered, rationale, and mitigation strategies for the chosen approach.

---

## Decision 1: PostgreSQL as Queue Backend

### Decision
Use the relational database as the job queue backend with optimistic locking, instead of dedicated message queue infrastructure (Redis, RabbitMQ, Amazon SQS).

### Context
FlowForge needs a reliable job queue that supports priority ordering, atomic claiming, retry with backoff, and dead letter routing. Traditional choices include Redis lists, RabbitMQ queues, or database-backed queues.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **Redis** | High throughput (100k+ ops/sec), pub/sub built-in | No ACID guarantees, data loss risk without persistence, additional infrastructure |
| **RabbitMQ** | Native queue semantics, dead letter exchanges, mature | Additional infrastructure, operational complexity, no built-in priority queues |
| **Amazon SQS** | Fully managed, infinite scaling | Vendor lock-in, added latency, cost at scale, no priority queues |
| **PostgreSQL** | ACID guarantees, no extra infra, transactional consistency, SQL queryability | Lower throughput than dedicated brokers |

### Rationale
- **ACID guarantees** for job state transitions — critical for financial and compliance workloads
- **No additional infrastructure** — the database is already required for application data
- **Transactional consistency** — job creation, status updates, and audit logging in a single database transaction
- **SQL queryability** — complex metrics queries (aggregations, time-series, error rate calculations) are straightforward in SQL
- **Works with existing expertise** — operations teams already manage PostgreSQL

### Mitigation
- `SELECT FOR UPDATE SKIP LOCKED` for contention-free claiming (PostgreSQL)
- Optimistic concurrency with version field for SQLite compatibility
- Composite indexes on `(queueId, status)`, `(status, scheduledAt)`, `(claimedBy)` for query performance
- Connection pooling with configurable pool sizes

### Impact
- **Positive:** Simplified architecture, no external message broker dependency, strong consistency guarantees
- **Negative:** Maximum throughput is bounded by database write capacity (~5,000-10,000 jobs/sec on moderate hardware)

---

## Decision 2: Modular Monolith

### Decision
Deploy as a single Next.js application with internal module boundaries, rather than separate microservices.

### Context
FlowForge has 14 distinct modules (Auth, Organization, Project, Queue, Job, Worker, Scheduler, Retry, Dashboard, Audit, Notification, AI Insights, DLQ, Security). Each could theoretically be a separate service.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **Microservices** | Independent scaling, technology diversity, team isolation | Network overhead, distributed transactions, operational complexity, debugging difficulty |
| **Modular Monolith** | Simple deployment, shared transactions, fast development, easy debugging | Cannot scale individual services independently |

### Rationale
- **Operational simplicity** — single deployable unit, no inter-service networking, no service discovery
- **Shared database transactions** — cross-module operations (e.g., enqueue job + audit log + WebSocket broadcast) are atomic
- **Faster development velocity** — no distributed system complexity, no API versioning between services
- **Future-proof** — the 14 modules have clear internal interfaces that can be extracted to microservices later if needed

### Mitigation
- In-process background workers share the server process (no separate worker deployment needed)
- Horizontal scaling of the entire monolith for increased capacity
- Clear internal module boundaries with well-defined interfaces
- Background services (monitor, scheduler, workers) are configurable via environment variables

### Impact
- **Positive:** Single deployment, atomic transactions, fast iteration
- **Negative:** Cannot independently scale the scheduler or worker pool; mitigated by in-process design and horizontal scaling

---

## Decision 3: WebSocket + Internal HTTP Broadcast

### Decision
Use a lightweight Socket.IO server as a dedicated WebSocket broker, with API routes broadcasting events via an internal HTTP endpoint (`POST /broadcast`).

### Context
The dashboard requires real-time updates for job status changes, worker heartbeats, notifications, and system health. Options included pure WebSocket, Server-Sent Events (SSE), polling, or a dedicated WebSocket broker.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **Pure Polling** | Simple to implement, no persistent connections | High server load, 3+ second latency, poor UX |
| **Server-Sent Events** | Simpler than WebSocket, native browser support | Unidirectional (server→client only), no binary data |
| **WebSocket in API Server** | No extra service, direct event emission | Couples connection management with request handling, harder to scale |
| **Dedicated WebSocket Broker** | Decoupled, scalable, clean separation | Additional service to deploy and manage |

### Rationale
- **Sub-second real-time updates** without polling overhead
- **Decouples WebSocket connection management** from API request handling — the API server doesn't need to track client connections
- **Internal broadcast endpoint** (`POST /broadcast`) allows any API route to push events without importing WebSocket libraries — simple fire-and-forget
- **JWT authentication shared** between REST and WebSocket — same token, same security model
- **Namespace isolation** — 4 namespaces (dashboard, jobs, workers, notifications) allow clients to subscribe only to relevant events

### Mitigation
- Auto-reconnect with exponential backoff (1s initial, 30s max, 10 attempts)
- Heartbeat protocol (every 30s) to detect stale connections
- Max 5 concurrent connections per user
- Falls back to HTTP long-polling if WebSocket connection fails
- Internal broadcast is fire-and-forget with 2-second timeout — failures don't break the request

### Impact
- **Positive:** Real-time updates, clean separation of concerns, shared auth, graceful degradation
- **Negative:** Requires a separate process (the WebSocket broker); mitigated by the mini-service being lightweight (single file, 174 lines)

---

## Decision 4: SQL-Based AI Insights with Optional OpenRouter

### Decision
Compute operational insights using SQL aggregation queries and in-memory analytics by default, with an optional OpenRouter integration for AI-powered analysis.

### Context
The spec requires "AI Insights" including failure analysis, anomaly detection, recommendations, and natural language summaries. Options included external AI APIs, local ML models, or pure SQL-based computation.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **External AI API (OpenAI/OpenRouter)** | Sophisticated analysis, natural language, pattern recognition | Cost, latency, dependency, privacy concerns |
| **Local ML Model** | No external dependency, privacy | Model training, deployment complexity, hardware requirements |
| **SQL-Based Computation** | Zero cost, predictable performance, no dependencies | Less sophisticated analysis, no natural language |

### Rationale
- **Zero additional infrastructure or API costs** for core operational metrics
- **Predictable performance** — bounded by database query time (typically < 100ms)
- **No external dependency** — insights work even without internet connectivity
- **Graceful degradation** — if the AI API is unavailable, insights are computed entirely from SQL
- **All AI functions have fallback responses** built in — the system never breaks if the API is down

### Mitigation
- Optional OpenRouter integration for AI-powered failure analysis, anomaly detection, and natural language recommendations
- The AI service (`src/lib/ai/service.ts`) checks for a valid API key before making calls
- All AI functions have hardcoded fallback responses that provide useful information without AI

### Impact
- **Positive:** Core insights work without any external service, zero additional cost, graceful degradation
- **Negative:** AI-powered features (natural language failure analysis, anomaly detection) require an OpenRouter API key

---

## Decision 5: SQLite for Development, PostgreSQL for Production

### Decision
Use SQLite in development for zero-configuration local setup, with PostgreSQL for production deployments.

### Context
Developers need to run the application locally without installing and configuring PostgreSQL. The Prisma ORM abstracts database differences.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **PostgreSQL Everywhere** | Same behavior in dev and prod | Requires Docker/PostgreSQL install for every developer |
| **SQLite Dev + PostgreSQL Prod** | Zero-config dev, production-grade prod | Behavioral differences between databases |
| **SQLite Everywhere** | Simplest setup | No SKIP LOCKED, limited concurrency, not production-suitable |

### Rationale
- **No Docker/PostgreSQL installation required** for local development
- **Database file is portable and reproducible** — can be committed to version control for demo data
- **Prisma ORM abstracts the differences** — only the `DATABASE_URL` connection string changes between environments
- **SQLite is sufficient for development** — single developer, no concurrent write contention

### Mitigation
- Job claiming uses optimistic concurrency (version field) instead of PostgreSQL advisory locks
- SQLite's file-level locking provides adequate safety for single-server development
- Production deployments use PostgreSQL with full `SELECT FOR UPDATE SKIP LOCKED` support
- The Prisma schema is the same for both databases — only the provider changes

### Impact
- **Positive:** Zero-configuration local development, portable database, easy CI/CD
- **Negative:** SQLite lacks `SELECT FOR UPDATE SKIP LOCKED` and concurrent write support; mitigated by optimistic locking

---

## Decision 6: In-Process Workers

### Decision
Run worker instances inside the main server process by default, with support for external standalone workers.

### Context
FlowForge needs worker processes to claim and execute jobs. Traditional approaches use separate worker processes or containerized workers. The sandbox environment kills background processes after ~10 seconds, making separate workers unreliable.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **Separate Worker Processes** | True isolation, independent scaling, production-standard | Killed by sandbox, deployment complexity, process management |
| **In-Process Workers** | Share server lifetime, no process management, auto-start/stop | Consume server resources, not isolated |
| **External Worker Service** | Fully managed, scalable | Additional infrastructure, network latency |

### Rationale
- **Eliminates the need for separate background process management**
- **Workers share the server's process lifetime** — no orphan processes, no watchdog scripts
- **Automatically start/stop with the server** — no manual worker management
- **Still register as real workers in the database** — visible in the dashboard, same heartbeat protocol
- **Functionally equivalent to standalone workers** — same job claiming, execution, retry, and DLQ routing logic

### Mitigation
- Configurable via `ENABLE_BACKGROUND_TASKS` environment variable
- Worker count limited to 3 by default, each with max 3 concurrent jobs (9 total concurrent executions)
- For production, external standalone workers (`scripts/worker.ts`) can be deployed alongside
- In-process workers use the same handler registry as standalone workers

### Impact
- **Positive:** No separate worker deployment needed, works in sandboxed environments, simple development
- **Negative:** Background processing consumes server resources; mitigated by configurable limits and external worker support

---

## Decision 7: In-Memory Rate Limiting

### Decision
Use a process-local token bucket for rate limiting, instead of Redis or another external store.

### Context
The spec requires rate limiting per IP (60/min) and per API key (600/min). Options included Redis-based rate limiting, database-backed, or in-memory.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **Redis** | Shared across instances, persistent, production-standard | Additional infrastructure, network latency |
| **Database-Backed** | Persistent, shared | Database load, slower, cleanup complexity |
| **In-Memory Token Bucket** | No dependencies, fast, simple | Not shared across instances, resets on restart |

### Rationale
- **No external dependency required** — works immediately without Redis
- **Sufficient for single-server deployments** — the common case for development and small-scale production
- **Simple implementation** — token bucket algorithm with automatic cleanup every 5 minutes
- **The interface is clean** — can be swapped to a Redis-backed implementation without changing callers

### Mitigation
- For production multi-server deployments, the rate limiter can be swapped to a Redis-backed implementation
- The `rateLimit()` function accepts `ip` and `userId` parameters — the interface is stable
- Bucket cleanup runs every 5 minutes to prevent unbounded memory growth
- Rate limits are generous (60/min per IP, 600/min per key) to minimize false positives

### Impact
- **Positive:** No Redis dependency, instant setup, fast (no network calls), automatic cleanup
- **Negative:** Rate limits reset on server restart; not shared across multiple instances; mitigated by clean interface for future Redis swap

---

## Decision 8: Correlation ID for Distributed Tracing

### Decision
Generate a unique correlation ID for every API request and propagate it through all service calls, database operations, WebSocket events, and audit log entries.

### Context
Debugging distributed operations (e.g., a job that was enqueued, claimed, executed, failed, retried, and moved to DLQ) requires tracing a single request across multiple components.

### Rationale
- **End-to-end traceability** — a single correlation ID links the API request, database writes, WebSocket broadcasts, and audit log entries
- **Simplifies debugging** — search for a correlation ID to see every operation related to a request
- **Compliance requirement** — audit logs must be traceable to the originating request
- **Low overhead** — a 20-character string propagated via headers and database columns

### Implementation
- Generated on the client side (`src/lib/stores/correlation-id.ts`) and sent as `X-Correlation-Id` header
- Propagated through all service calls, database writes, and WebSocket events
- Stored in audit logs, job records, and all entity tables with a `correlationId` field
- Included in all API error responses for debugging

### Impact
- **Positive:** Complete request traceability, simplified debugging, compliance-ready
- **Negative:** Additional database column on every table; mitigated by nullable field with no index overhead

---

## Decision 9: Optimistic Concurrency for Job Claiming

### Decision
Use optimistic concurrency control (version field) for job claiming, with a fallback to `SELECT FOR UPDATE SKIP LOCKED` on PostgreSQL.

### Context
Multiple workers compete to claim jobs from the same queue. The system must prevent two workers from claiming the same job (double-execution) while maximizing throughput.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **Pessimistic Locking** | Guaranteed exclusive access | Blocks other workers, reduces throughput, deadlock risk |
| **Optimistic Locking** | No blocking, high throughput | Retry on conflict, wasted queries |
| **SELECT FOR UPDATE SKIP LOCKED** | Atomic, non-blocking, PostgreSQL-native | Not available on SQLite |

### Rationale
- **Optimistic locking works on both SQLite and PostgreSQL** — the version field is standard SQL
- **No blocking** — workers never wait for locks; they either claim successfully or move to the next candidate
- **High throughput** — multiple workers can scan for jobs simultaneously
- **PostgreSQL production deployments** can use `SELECT FOR UPDATE SKIP LOCKED` for even better performance

### Implementation
- Each job has a `version` field (integer, starts at 0)
- Claiming uses `UPDATE ... WHERE id = ? AND version = ?` — if another worker claimed it, the version doesn't match and the update affects 0 rows
- On conflict, the worker recursively tries the next candidate
- The version is incremented on every status change

### Impact
- **Positive:** Works on all database backends, no blocking, simple implementation
- **Negative:** Workers may waste queries on contended jobs; mitigated by `take: 10` candidate batching

---

## Decision 10: RBAC with Permission Matrix

### Decision
Implement role-based access control with a hardcoded permission matrix defining exactly which actions each role can perform on each resource.

### Context
The spec defines 4 roles (OWNER, ADMIN, MEMBER, VIEWER) and 9 resource types (organization, project, queue, job, worker, dashboard, audit, notification, schedule). Each role has specific permissions per resource.

### Alternatives Considered
| Alternative | Pros | Cons |
|---|---|---|
| **Hardcoded Matrix** | Simple, predictable, easy to audit | Requires code change to modify permissions |
| **Database-Driven Permissions** | Flexible, configurable at runtime | Complex, slower, harder to audit |
| **Policy Engine (e.g., OPA)** | Extremely flexible, decoupled | Overkill for 4 roles × 9 resources, additional infrastructure |

### Rationale
- **The permission matrix is well-defined and stable** — the spec explicitly defines every role's permissions
- **Simple and predictable** — the matrix is a single TypeScript object that's easy to read and audit
- **Fast** — permission checks are O(1) object lookups, no database queries
- **Testable** — the matrix can be exhaustively tested (and is, in `tests/rbac.test.ts`)

### Implementation
- The matrix is defined in `src/lib/auth/middleware.ts` as a `Record<Role, Partial<Record<Resource, Action[]>>>`
- Two functions: `checkPermission()` (boolean) and `authorize()` (throws on denial)
- Used in API routes via `requireRole()` and `authorize()` calls

### Impact
- **Positive:** Fast, simple, testable, auditable
- **Negative:** Permission changes require a code deployment; acceptable given the stability of the spec

---

## Summary

| # | Decision | Key Trade-off | Mitigation |
|---|---|---|---|
| 1 | PostgreSQL as Queue Backend | Lower throughput vs. ACID guarantees | SKIP LOCKED, indexes, connection pooling |
| 2 | Modular Monolith | Cannot scale services independently | Horizontal scaling, in-process workers |
| 3 | WebSocket + Internal HTTP | Extra service to manage | Lightweight broker (174 lines), auto-reconnect |
| 4 | SQL-Based AI Insights | Less sophisticated analysis | Optional OpenRouter integration, graceful fallback |
| 5 | SQLite Dev + PostgreSQL Prod | Behavioral differences | Optimistic locking, Prisma abstraction |
| 6 | In-Process Workers | Server resource consumption | Configurable limits, external worker support |
| 7 | In-Memory Rate Limiting | Not shared across instances | Clean interface for Redis swap |
| 8 | Correlation ID Tracing | Extra database columns | Nullable fields, no index overhead |
| 9 | Optimistic Concurrency | Wasted queries on conflict | Candidate batching (take: 10) |
| 10 | Hardcoded RBAC Matrix | Requires code deploy for changes | Well-defined, stable, exhaustively tested |