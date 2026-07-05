# FlowForge — Enterprise Workflow Orchestration Platform

> **Automate. Monitor. Scale.** — The enterprise platform for reliable asynchronous workflow execution.

FlowForge is a complete enterprise-grade workflow orchestration platform that enables organizations to automate, schedule, execute, and monitor asynchronous business workflows through distributed worker nodes. It provides reliable execution, configurable retry policies, intelligent queue management, comprehensive analytics, and full operational visibility.

---

## 📋 Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Setup Instructions](#setup-instructions)
- [Architecture](#architecture)
- [ER Diagram](#er-diagram)
- [API Documentation](#api-documentation)
- [Design Decisions](#design-decisions)
- [Testing](#testing)
- [Deployment](#deployment)
- [Deliverables Index](#deliverables-index)

---

## ✨ Features

| Module | Capabilities |
|---|---|
| **Authentication** | JWT access/refresh tokens, Bcrypt password hashing, password reset, session management |
| **Organization** | Multi-tenant isolation, RBAC (Owner/Admin/Member/Viewer), member management |
| **Project** | Project lifecycle with environment isolation, configuration management |
| **Queue** | Priority-based queuing, pause/resume, concurrency control, rate limiting, comprehensive metrics |
| **Job** | 5 job types (Immediate, Delayed, Scheduled, Recurring, Batch), full state machine, execution history |
| **Worker** | Dynamic registration, heartbeat monitoring, concurrent execution, graceful shutdown |
| **Scheduler** | Cron expressions, one-time schedules, interval schedules, timezone-aware, misfire handling |
| **Retry Engine** | 3 strategies (Fixed, Linear, Exponential), jitter support, configurable policies |
| **Dead Letter Queue** | Automatic DLQ routing, requeue with payload modification, PENDING_REVIEW/REQUEUED/DISCARDED states |
| **Dashboard** | Real-time KPIs, charts, system health, activity feed, global search, layout personalization |
| **Audit** | Complete audit trail with IP, browser fingerprint, correlation ID, append-only, CSV/JSON export |
| **Notifications** | Multi-channel (in-app, email, Slack, PagerDuty, webhook), severity-based escalation |
| **AI Insights** | Operational summaries, performance rankings, bottleneck detection, actionable recommendations |
| **WebSocket** | Real-time bidirectional communication across 4 namespaces (dashboard, jobs, workers, notifications) |

---

## 🛠 Tech Stack

### Backend
| Component | Technology |
|---|---|
| Runtime | [Next.js 16](https://nextjs.org/) (React Server Components + API Routes) |
| Language | [TypeScript 5](https://www.typescriptlang.org/) |
| Database | [SQLite](https://www.sqlite.org/) (dev) / [PostgreSQL](https://www.postgresql.org/) (production) |
| ORM | [Prisma 6](https://www.prisma.io/) |
| Auth | [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) + [bcryptjs](https://github.com/dcodeIO/bcrypt.js) |
| Validation | [Zod 4](https://zod.dev/) |
| AI | [OpenAI SDK](https://github.com/openai/openai-node) (OpenRouter) |

### Frontend
| Component | Technology |
|---|---|
| Framework | [React 19](https://react.dev/) + [Next.js 16](https://nextjs.org/) |
| Styling | [Tailwind CSS 4](https://tailwindcss.com/) |
| Components | [shadcn/ui](https://ui.shadcn.com/) (Radix primitives) |
| State | [Zustand 5](https://github.com/pmndrs/zustand) (client) + [TanStack React Query 5](https://tanstack.com/query) (server) |
| Charts | [Recharts 2](https://recharts.org/) |
| Tables | [TanStack React Table 8](https://tanstack.com/table) |
| Forms | [react-hook-form 7](https://react-hook-form.com/) + [Zod](https://zod.dev/) |
| WebSocket | [Socket.IO Client 4](https://socket.io/) |
| Drag & Drop | [@dnd-kit](https://dndkit.com/) |

### Infrastructure
| Component | Technology |
|---|---|
| WebSocket Broker | [Socket.IO](https://socket.io/) (separate mini-service) |
| Reverse Proxy | [Caddy](https://caddyserver.com/) (dev) |

---

## 📁 Project Structure

```
flowforge/
├── prisma/
│   └── schema.prisma          # Database schema (15 models)
├── src/
│   ├── app/
│   │   ├── api/v1/            # REST API route handlers
│   │   │   ├── auth/          # Login, register, refresh, reset-password
│   │   │   ├── organizations/ # Organization CRUD
│   │   │   ├── projects/      # Project CRUD
│   │   │   ├── queues/        # Queue CRUD, pause/resume, metrics
│   │   │   ├── jobs/          # Enqueue, cancel, claim, status, retry
│   │   │   ├── workers/       # Register, heartbeat, shutdown
│   │   │   ├── schedules/     # Schedule CRUD, pause/resume
│   │   │   ├── dashboard/     # KPIs, charts, system health, activity
│   │   │   ├── insights/      # AI-powered operational insights
│   │   │   ├── audit/         # Audit log query, export
│   │   │   ├── notifications/ # Notification CRUD, acknowledge
│   │   │   └── dlq/           # DLQ list, requeue, discard
│   │   └── login/             # Login page
│   ├── components/
│   │   ├── ui/                # shadcn/ui primitives (~30 components)
│   │   └── flowforge/         # Domain-specific components
│   ├── lib/
│   │   ├── auth/              # JWT, crypto, middleware
│   │   ├── ai/                # AI insights engine
│   │   ├── audit/             # Audit logging
│   │   ├── dashboard/         # KPI & chart computation
│   │   ├── insights/          # Operational insights
│   │   ├── job/               # Job lifecycle, state machine, handlers
│   │   ├── notification/      # Alert rules, multi-channel dispatch
│   │   ├── queue/             # Queue metrics
│   │   ├── retry/             # Retry engine (Fixed/Linear/Exponential)
│   │   ├── scheduler/         # Cron parser, dispatch
│   │   ├── security/          # Rate limiting
│   │   ├── stores/            # Zustand stores, API client
│   │   ├── worker/            # In-process workers, stale monitor
│   │   └── ws/                # WebSocket broadcast, client hook
│   ├── hooks/                 # React hooks
│   └── types/                 # TypeScript type definitions
├── mini-services/
│   └── flowforge-ws/          # Standalone WebSocket broker (port 3003)
├── scripts/
│   ├── seed.ts                # Demo data seeder
│   └── worker.ts              # Standalone worker agent
├── tests/                     # Test suite (6 files)
└── spec_full.txt              # Original technical specification
```

---

## 🚀 Setup Instructions

### Prerequisites

- **Node.js** 18+ (recommended: 20 LTS)
- **Bun** 1.x (for the WebSocket broker mini-service)
- A package manager: `npm`, `pnpm`, or `yarn`

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd flowforge

# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Push the schema to SQLite database
npx prisma db push

# Seed demo data (creates user, org, projects, queues, jobs, workers)
npx tsx scripts/seed.ts
```

### Environment Variables

Create a `.env` file in the project root:

```env
# Database
DATABASE_URL="file:./custom.db"

# JWT Secrets (generate strong random values)
JWT_ACCESS_SECRET="your-256-bit-access-secret"
JWT_REFRESH_SECRET="your-256-bit-refresh-secret"

# Encryption key (64 hex chars = 32 bytes)
AES_ENC_KEY="your-64-hex-char-encryption-key"

# Password reset
PWD_RESET_SECRET="your-reset-secret"

# Optional: AI Insights via OpenRouter
OPENROUTER_API_KEY="sk-or-v1-..."
OPENROUTER_MODEL="gpt-oss-120b"

# Background tasks (set to 1 to enable in-process workers, monitor & scheduler)
ENABLE_BACKGROUND_TASKS=1

# Service name (for logging)
SERVICE_NAME="flowforge-api"

# Log level (DEBUG, INFO, WARN, ERROR)
LOG_LEVEL="INFO"

# Rate limiting
RATE_LIMIT_IP_PER_MIN=60
RATE_LIMIT_KEY_PER_MIN=600
```

### Running Locally

```bash
# Terminal 1: Start the WebSocket broker
cd mini-services/flowforge-ws
bun install
bun start

# Terminal 2: Start the main application
cd flowforge
npm run dev
```

The app will be available at `http://localhost:3000`.

**Demo credentials:** `demo@flowforge.io` / `Password1`

### Build for Production

```bash
npm run build
npm start
```

---

## 🏗 Architecture

FlowForge adopts a **modular monolith** architecture with clearly defined internal service boundaries. The application is deployed as a single Next.js server process, with a separate lightweight WebSocket broker for real-time communications.

For a complete architecture overview including:
- **High-level system diagram**
- **Architectural layers** (Presentation, API Gateway, Service, Data Access, Infrastructure)
- **Core services** (12 services with responsibilities and key files)
- **Communication patterns** (Synchronous, Asynchronous, Event-Driven, Internal)
- **Background services** (Worker Monitor, Scheduler, In-Process Workers)
- **Data flow: Job lifecycle** (complete end-to-end flow diagram)
- **Directory map**

👉 See **[`docs/architecture.md`](docs/architecture.md)**

---

## 📊 ER Diagram

The database schema follows a hierarchical ownership pattern from **Organization** down to individual **Jobs**, with **Workers** operating independently across queues. The schema includes 15 models with full relationships, constraints, and indexes.

For the complete ER diagram including:
- **Full Mermaid ER diagram** with all 15 models and their attributes
- **Entity relationships table** (15 relationships documented)
- **Key constraints** (7 constraints with scope and implementation)
- **Database indexes** (14 indexes with purposes)
- **Physical schema notes**

👉 See **[`docs/er-diagram.md`](docs/er-diagram.md)**

---

## 📡 API Documentation

All API endpoints are versioned under `/api/v1/`. Authentication is via JWT Bearer token in the `Authorization: Bearer <token>` header.

For the complete API reference including:
- **Standard response/error formats** with error code table
- **13 API modules** with 68 total endpoints
- **Request/response examples** with JSON bodies
- **Authentication & RBAC requirements** per endpoint
- **WebSocket endpoints** (4 namespaces, events, client events, room scoping)
- **Retry strategy formulas** (Fixed, Linear, Exponential)

👉 See **[`docs/api-documentation.md`](docs/api-documentation.md)**

---

## ⚖️ Design Decisions

This document captures 10 major architectural and design trade-offs made during the development of FlowForge, covering queue backend, deployment architecture, real-time communication, AI insights, database choice, worker model, rate limiting, distributed tracing, concurrency control, and authorization.

Each decision includes:
- **Decision** — What was chosen
- **Context** — Why the decision was needed
- **Alternatives Considered** — Other options with pros/cons
- **Rationale** — Why the chosen approach was selected
- **Mitigation** — How trade-offs are addressed
- **Impact** — Positive and negative consequences

👉 See **[`docs/design-decisions.md`](docs/design-decisions.md)**

---

## 🧪 Testing

### Test Suite

The project includes **6 test files** covering critical functionality:

| Test File | Description |
|---|---|
| `tests/jwt.test.ts` | JWT token generation, signing, verification, expiry |
| `tests/rbac.test.ts` | Role-based access control matrix, permission checks |
| `tests/state-machine.test.ts` | Job state transition validation (all valid/invalid transitions) |
| `tests/retry-engine.test.ts` | Retry strategies (Fixed, Linear, Exponential), backoff calculation, jitter |
| `tests/audit-context.test.ts` | Audit context extraction from requests |
| `tests/in-process-worker.test.ts` | In-process worker registration, heartbeat, job lifecycle |

### Running Tests

```bash
# Run all tests
npm test

# Run with UI
npx vitest --ui

# Run specific test file
npx vitest tests/jwt.test.ts

# Run with coverage
npx vitest --coverage
```

### Test Coverage Areas

- **JWT**: Signing, verification, expiry validation, audience/issuer claims, token type enforcement
- **RBAC**: Permission matrix completeness, role hierarchy, action/resource validation
- **State Machine**: 8 job states, all valid transitions, invalid transition rejection
- **Retry Engine**: 3 strategies with configurable parameters, edge cases (max retries, jitter, delay caps)
- **Audit**: Context extraction from headers, IP parsing from X-Forwarded-For
- **Worker**: Registration, heartbeat cycles, job claiming, execution lifecycle, error handling

---

## 🚢 Deployment

### Vercel Free Tier Analysis

The project is a **Next.js 16** application and can be deployed to Vercel's free tier, but with some limitations:

#### What Works on Vercel Free

| Feature | Status |
|---|---|
| All API routes (`/api/v1/*`) | ✅ Works as serverless functions |
| All UI pages and components | ✅ Works (SSR + client components) |
| JWT authentication | ✅ Works |
| Database CRUD operations | ✅ Works (with PostgreSQL) |
| Dashboard KPIs & charts | ✅ Works |
| AI Insights (SQL-based) | ✅ Works without API key |
| AI Insights (OpenRouter) | ✅ Works with graceful fallback |
| Audit logging | ✅ Works |
| Notifications | ✅ Works |
| Rate limiting | ✅ Works (per-function instance) |

#### Required Changes for Vercel

1. **Database: SQLite → PostgreSQL** (critical)
   - Change `prisma/schema.prisma` provider to `postgresql`
   - Use [Neon](https://neon.tech/) (free: 0.5GB) or [Supabase](https://supabase.com/) (free: 500MB)
   - Update `DATABASE_URL` environment variable
   - Cost: **$0**

2. **WebSocket → Polling or Pusher** (required)
   - The Socket.IO server cannot run on Vercel (needs persistent process)
   - **Option A (free)**: Replace WebSocket calls with periodic API polling
   - **Option B (free tier)**: Integrate [Pusher](https://pusher.com/) (100 connections, 200k msg/day free)
   - Remove `mini-services/flowforge-ws/` dependency

3. **Background Services → Vercel Cron Jobs** (recommended)
   - **Scheduler**: Use Vercel Cron Jobs (2 free) → create `/api/cron/scheduler`
   - **Worker Monitor**: Use Vercel Cron Jobs → create `/api/cron/monitor`
   - **In-Process Workers**: Remove (or deploy externally on [Render](https://render.com/) free tier)

4. **Configuration Changes**
   - Remove `output: "standalone"` from `next.config.ts`
   - Set `ENABLE_BACKGROUND_TASKS=0` (no in-process workers on serverless)
   - Add `vercel.json` for routing configuration

#### Environment Variables (Vercel)

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgresql://...` (Neon/Supabase connection string) |
| `JWT_ACCESS_SECRET` | `<random-256-bit-key>` |
| `JWT_REFRESH_SECRET` | `<random-256-bit-key>` |
| `AES_ENC_KEY` | `<64-hex-chars>` |
| `PWD_RESET_SECRET` | `<random-string>` |
| `ENABLE_BACKGROUND_TASKS` | `0` |
| `OPENROUTER_API_KEY` | `<optional>` |

#### Self-Hosted Deployment

For full functionality without limitations:

```bash
# Build standalone
npm run build

# The standalone build is in .next/standalone/
# Copy public/ assets
cp -r public .next/standalone/

# Start with background tasks
ENABLE_BACKGROUND_TASKS=1 NODE_ENV=production node .next/standalone/server.js

# Start WebSocket broker separately (in another terminal)
cd mini-services/flowforge-ws
bun start
```

---

## 📑 Deliverables Index

This project fulfills the following deliverable requirements:

| # | Deliverable | Location | Description |
|---|---|---|---|
| 1 | **Source code** | `src/` | Complete Next.js 16 application with 14 modules, 30+ API routes, 40+ UI components |
| 2 | **Setup instructions** | `README.md` (this file) | Comprehensive setup guide with prerequisites, installation, environment variables, and local run instructions |
| 3 | **Architecture diagram** | [`docs/architecture.md`](docs/architecture.md) | System diagram, architectural layers, 12 core services, communication patterns, background services, data flow, directory map |
| 4 | **ER diagram** | [`docs/er-diagram.md`](docs/er-diagram.md) | Full Mermaid ER diagram with all 15 models, attributes, relationships, constraints, indexes, and physical schema notes |
| 5 | **API documentation** | [`docs/api-documentation.md`](docs/api-documentation.md) | Complete reference for 68 endpoints across 13 modules with request/response examples, auth requirements, WebSocket events, and retry strategy formulas |
| 6 | **Design decisions** | [`docs/design-decisions.md`](docs/design-decisions.md) | 10 major trade-offs documented with decision, context, alternatives, rationale, mitigation, and impact |
| 7 | **Automated tests** | `tests/` | 6 test files covering JWT, RBAC, state machine, retry engine, audit context, and in-process workers |

---

## 📄 License

Copyright 2026 FlowForge Inc. All rights reserved.