# FlowForge API Documentation

> **Version:** v1 (URL-path based)  
> **Base URL:** `http://localhost:3000/api/v1` (development)  
> **Last updated:** July 2026

---

## Overview

All API endpoints are versioned under `/api/v1/`. Authentication is via JWT Bearer token in the `Authorization` header. Responses follow a standardized format.

### Standard Response Format

```json
// Success (200/201)
{
  "data": { ... },
  "meta": {
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 50,
      "totalPages": 3
    },
    "correlation_id": "abc123..."
  }
}

// Success (204 - No Content)
// Empty response body

// Error (4xx/5xx)
{
  "error": {
    "code": "NOT_FOUND",
    "message": "Queue not found: q_abc123",
    "details": null,
    "correlation_id": "abc123..."
  }
}
```

### Error Codes

| HTTP Status | Code | Description |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Request validation failed |
| 401 | `UNAUTHORIZED` | Missing or invalid authentication |
| 403 | `FORBIDDEN` | Insufficient permissions |
| 404 | `NOT_FOUND` | Resource not found |
| 409 | `CONFLICT` | State conflict (e.g., invalid transition) |
| 409 | `INVALID_STATE_TRANSITION` | Invalid job status transition |
| 422 | `QUOTA_EXCEEDED` | Resource quota exceeded |
| 429 | `RATE_LIMIT_EXCEEDED` | Rate limit hit |
| 500 | `INTERNAL_ERROR` | Unexpected server error |

### Authentication

All endpoints except auth registration/login require a JWT Bearer token:

```
Authorization: Bearer <access_token>
```

Tokens are obtained via `POST /auth/login`. Access tokens expire after 15 minutes. Use `POST /auth/refresh` to obtain a new access token.

---

## Authentication Module

Endpoints for user registration, login, token management, and password reset.

### POST /auth/register

Register a new user account.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "firstName": "John",
  "lastName": "Doe"
}
```

**Response (201):**
```json
{
  "data": {
    "user": {
      "id": "cm7...",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe",
      "status": "ACTIVE",
      "createdAt": "2026-07-05T12:00:00.000Z"
    },
    "accessToken": "eyJhbG...",
    "refreshToken": "rt_abc..."
  }
}
```

### POST /auth/login

Authenticate and receive JWT tokens.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "SecurePass123!"
}
```

**Response (200):**
```json
{
  "data": {
    "user": {
      "id": "cm7...",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe",
      "role": "OWNER",
      "organizationId": "org_...",
      "organizationName": "My Org",
      "organizationSlug": "my-org"
    },
    "accessToken": "eyJhbG...",
    "refreshToken": "rt_abc..."
  }
}
```

### POST /auth/refresh

Obtain a new access token using a refresh token.

**Request:**
```json
{
  "refreshToken": "rt_abc..."
}
```

**Response (200):**
```json
{
  "data": {
    "accessToken": "eyJhbG..."
  }
}
```

### POST /auth/logout

Invalidate the current session.

**Auth:** Required

**Request:**
```json
{
  "refreshToken": "rt_abc..."
}
```

**Response (200):**
```json
{
  "data": { "message": "Logged out successfully" }
}
```

### POST /auth/request-reset

Request a password reset email.

**Request:**
```json
{
  "email": "user@example.com"
}
```

**Response (200):**
```json
{
  "data": { "message": "If the email exists, a reset link has been sent" }
}
```

### POST /auth/reset-password

Reset password using a reset token.

**Request:**
```json
{
  "token": "reset_token_...",
  "password": "NewSecurePass456!"
}
```

**Response (200):**
```json
{
  "data": { "message": "Password reset successfully" }
}
```

---

## Organization Module

Multi-tenant organization management with member administration.

### GET /organizations

List organizations for the authenticated user.

**Auth:** Required  
**Roles:** All

**Response (200):**
```json
{
  "data": [
    {
      "id": "org_...",
      "name": "My Organization",
      "slug": "my-org",
      "description": "Description",
      "status": "ACTIVE",
      "memberCount": 5,
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

### POST /organizations

Create a new organization.

**Auth:** Required  
**Roles:** OWNER

**Request:**
```json
{
  "name": "My Organization",
  "slug": "my-org",
  "description": "Optional description"
}
```

**Response (201):**
```json
{
  "data": {
    "id": "org_...",
    "name": "My Organization",
    "slug": "my-org",
    "status": "ACTIVE",
    "createdAt": "2026-07-05T12:00:00.000Z"
  }
}
```

### GET /organizations/:id

Get organization details.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### PATCH /organizations/:id

Update organization settings.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### DELETE /organizations/:id

Delete an organization.

**Auth:** Required  
**Roles:** OWNER

### GET /organizations/:id/members

List organization members.

**Auth:** Required  
**Roles:** OWNER, ADMIN

**Response (200):**
```json
{
  "data": [
    {
      "userId": "cm7...",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe",
      "role": "ADMIN",
      "joinedAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

### POST /organizations/:id/members

Add a member to the organization.

**Auth:** Required  
**Roles:** OWNER, ADMIN

**Request:**
```json
{
  "email": "user@example.com",
  "role": "MEMBER"
}
```

### PATCH /organizations/:id/members/:userId

Update a member's role.

**Auth:** Required  
**Roles:** OWNER

**Request:**
```json
{
  "role": "ADMIN"
}
```

### DELETE /organizations/:id/members/:userId

Remove a member from the organization.

**Auth:** Required  
**Roles:** OWNER, ADMIN

---

## Project Module

Project lifecycle management within an organization.

### GET /projects

List projects.

**Auth:** Required  
**Roles:** All

**Query Parameters:**
- `organizationId` (optional) — Filter by organization

### POST /projects

Create a project.

**Auth:** Required  
**Roles:** OWNER, ADMIN

**Request:**
```json
{
  "organizationId": "org_...",
  "name": "Payments",
  "slug": "payments",
  "description": "Payment processing workflows"
}
```

### GET /projects/:id

Get project details.

**Auth:** Required  
**Roles:** All

### PATCH /projects/:id

Update project.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### DELETE /projects/:id

Delete a project.

**Auth:** Required  
**Roles:** OWNER, ADMIN

---

## Queue Module

Queue management with pause/resume, metrics, and purge operations.

### GET /queues

List queues.

**Auth:** Required  
**Roles:** All

**Query Parameters:**
- `projectId` (optional) — Filter by project
- `status` (optional) — Filter by status (ACTIVE, PAUSED)

### POST /queues

Create a queue.

**Auth:** Required  
**Roles:** OWNER, ADMIN, MEMBER

**Request:**
```json
{
  "projectId": "proj_...",
  "name": "high-priority",
  "priority": 10,
  "concurrency": 5,
  "timeoutSeconds": 60,
  "retryPolicyId": "rp_...",
  "maxRetries": 3,
  "deadLetterEnabled": true,
  "rateLimitPerMinute": 0,
  "alertThresholdDepth": 10000,
  "alertThresholdErrorRate": 5.0
}
```

### GET /queues/:id

Get queue details.

**Auth:** Required  
**Roles:** All

### PATCH /queues/:id

Update queue configuration.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### DELETE /queues/:id

Delete a queue.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### POST /queues/:id/pause

Pause a queue. Workers stop claiming new jobs from this queue.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### POST /queues/:id/resume

Resume a paused queue.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### GET /queues/:id/metrics

Get comprehensive queue metrics.

**Auth:** Required  
**Roles:** All

**Response (200):**
```json
{
  "data": {
    "depth": 42,
    "saturation": 15.5,
    "throughput": 120,
    "latency": 350,
    "avgWaitTime": 280,
    "longestWaitingMs": 15000,
    "peakQueueSize": 100,
    "jobsProcessedToday": 1500,
    "errorRate": 2.3,
    "processingRate": 40
  }
}
```

### DELETE /queues/:id/jobs

Purge all jobs from a queue.

**Auth:** Required  
**Roles:** OWNER, ADMIN

---

## Job Module

Job lifecycle management — enqueue, cancel, claim, status updates, and retry.

### GET /jobs

List jobs with pagination and filtering.

**Auth:** Required  
**Roles:** All

**Query Parameters:**
- `queueId` (optional) — Filter by queue
- `status` (optional) — Filter by status
- `type` (optional) — Filter by type
- `page` (default: 1) — Page number
- `pageSize` (default: 20) — Items per page
- `search` (optional) — Full-text search

### POST /jobs

Enqueue a new job.

**Auth:** Required  
**Roles:** OWNER, ADMIN, MEMBER

**Request:**
```json
{
  "queueId": "queue_...",
  "type": "IMMEDIATE",
  "priority": 5,
  "payload": { "task": "process-payment", "amount": 100 },
  "scheduledAt": null,
  "maxAttempts": 3,
  "correlationId": "req_abc..."
}
```

**Job Types:**
| Type | Description | scheduledAt |
|---|---|---|
| `IMMEDIATE` | Execute as soon as possible | null |
| `DELAYED` | Execute after a delay | Future timestamp |
| `SCHEDULED` | Execute at a specific time | Future timestamp |
| `RECURRING` | Recurring execution (via scheduler) | null |
| `BATCH` | Batch processing | null |

### GET /jobs/:id

Get complete job details including execution history.

**Auth:** Required  
**Roles:** All

**Response (200):**
```json
{
  "data": {
    "id": "job_...",
    "queueId": "queue_...",
    "type": "IMMEDIATE",
    "status": "COMPLETED",
    "priority": 5,
    "payload": { "task": "process-payment" },
    "result": { "success": true },
    "errorMessage": null,
    "attemptCount": 1,
    "maxAttempts": 3,
    "waitTimeMs": 120,
    "createdAt": "2026-07-05T12:00:00.000Z",
    "startedAt": "2026-07-05T12:00:00.120Z",
    "completedAt": "2026-07-05T12:00:01.500Z",
    "executions": [
      {
        "id": "exec_...",
        "workerId": "worker_...",
        "status": "COMPLETED",
        "startedAt": "2026-07-05T12:00:00.120Z",
        "completedAt": "2026-07-05T12:00:01.500Z",
        "durationMs": 1380,
        "output": { "success": true }
      }
    ]
  }
}
```

### POST /jobs/:id/cancel

Cancel a pending job (DRAFT, QUEUED, or SCHEDULED status only).

**Auth:** Required  
**Roles:** OWNER, ADMIN, MEMBER

### POST /jobs/claim

Claim the next available job for a worker (internal worker endpoint).

**Auth:** Required  
**Roles:** MEMBER+

**Request:**
```json
{
  "workerId": "worker_...",
  "queueIds": ["queue_..."]
}
```

### PATCH /jobs/:id/status

Update job status (internal worker endpoint).

**Auth:** Required  
**Roles:** MEMBER+

**Request:**
```json
{
  "status": "RUNNING",
  "workerId": "worker_..."
}
```

### POST /jobs/:id/retry

Retry a failed job.

**Auth:** Required  
**Roles:** OWNER, ADMIN, MEMBER

---

## Worker Module

Worker registration, heartbeat, and lifecycle management.

### GET /workers

List all workers.

**Auth:** Required  
**Roles:** All

**Query Parameters:**
- `status` (optional) — Filter by status (ONLINE, OFFLINE, SHUTTING_DOWN)

### POST /workers/register

Register a new worker.

**Auth:** Required  
**Roles:** All

**Request:**
```json
{
  "name": "worker-01",
  "hostname": "host-01",
  "maxConcurrency": 5,
  "version": "2.0.0",
  "tags": ["payments", "high-priority"]
}
```

### GET /workers/:id

Get worker details.

**Auth:** Required  
**Roles:** All

### POST /workers/:id/heartbeat

Send a heartbeat update.

**Auth:** Required  
**Roles:** All

**Request:**
```json
{
  "currentLoad": 3,
  "activeJobIds": ["job_1", "job_2", "job_3"],
  "cpuUsage": 45.2,
  "memoryUsage": 62.1
}
```

### POST /workers/:id/shutdown

Notify the system of graceful shutdown.

**Auth:** Required  
**Roles:** All

**Request:**
```json
{
  "graceful": true,
  "gracePeriodMs": 30000
}
```

---

## Schedule Module

Cron-based recurring and one-time schedule management.

### GET /schedules

List schedules.

**Auth:** Required  
**Roles:** All

**Query Parameters:**
- `queueId` (optional) — Filter by queue
- `status` (optional) — Filter by status

### POST /schedules

Create a schedule.

**Auth:** Required  
**Roles:** OWNER, ADMIN, MEMBER

**Request:**
```json
{
  "queueId": "queue_...",
  "name": "Daily Reconciliation",
  "cronExpression": "0 2 * * *",
  "payload": { "type": "reconciliation" },
  "timezone": "UTC"
}
```

**Schedule Types:**
| Type | Fields |
|---|---|
| Cron | `cronExpression` (5-field standard cron) |
| One-Time | `scheduledAt` (ISO 8601 datetime) |
| Interval | `intervalMs` (milliseconds between runs) |

### GET /schedules/:id

Get schedule details.

**Auth:** Required  
**Roles:** All

### PATCH /schedules/:id

Update schedule.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### DELETE /schedules/:id

Delete a schedule.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### POST /schedules/:id/pause

Pause a schedule.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### POST /schedules/:id/resume

Resume a paused schedule.

**Auth:** Required  
**Roles:** OWNER, ADMIN

---

## Dashboard Module

Real-time operational data, KPIs, charts, system health, and activity feed.

### GET /dashboard/kpi

Get KPI data for the dashboard.

**Auth:** Required

**Response (200):**
```json
{
  "data": {
    "totalJobs": 15000,
    "runningJobs": 3,
    "completed24h": 1200,
    "failed24h": 15,
    "pendingJobs": 42,
    "retryQueue": 5,
    "deadLetter": 8,
    "workersOnline": 4,
    "avgWaitTimeMs": 280,
    "systemHealth": "HEALTHY"
  }
}
```

### GET /dashboard/charts

Get time-series chart data.

**Auth:** Required

**Query Parameters:**
- `hours` (default: 24) — Lookback window in hours

**Response (200):**
```json
{
  "data": {
    "jobsOverTime": [
      { "timestamp": "2026-07-04T12:00:00.000Z", "completed": 50, "failed": 1, "enqueued": 55 }
    ],
    "successRate": [
      { "timestamp": "2026-07-04T12:00:00.000Z", "rate": 98.0 }
    ],
    "avgExecutionTime": [
      { "timestamp": "2026-07-04T12:00:00.000Z", "avgMs": 1200 }
    ],
    "queueDepth": [
      { "queueId": "queue_...", "queueName": "high-priority", "depth": 10, "status": "ACTIVE" }
    ],
    "workerUtilization": [
      { "workerId": "worker_...", "workerName": "worker-01", "load": 2, "max": 5, "cpu": 35, "memory": 48 }
    ]
  }
}
```

### GET /dashboard/health

Get system health status.

**Auth:** Required

**Response (200):**
```json
{
  "data": {
    "api": "HEALTHY",
    "database": "HEALTHY",
    "scheduler": "ACTIVE",
    "workerService": "HEALTHY",
    "storage": "HEALTHY",
    "memory": "HEALTHY",
    "cpu": "HEALTHY"
  }
}
```

### GET /dashboard/activity

Get recent activity feed.

**Auth:** Required

**Query Parameters:**
- `limit` (default: 50) — Number of events

### GET /dashboard/search

Global search across jobs, workers, queues, and projects.

**Auth:** Required

**Query Parameters:**
- `q` — Search query string

---

## Audit Module

Comprehensive audit trail with filtering and export.

### GET /audit/logs

Query audit logs.

**Auth:** Required  
**Roles:** OWNER, ADMIN

**Query Parameters:**
- `organizationId` — Filter by organization
- `actorId` — Filter by user
- `action` — Filter by action type
- `resourceType` — Filter by resource type
- `resourceId` — Filter by resource ID
- `from` — Start date (ISO 8601)
- `to` — End date (ISO 8601)
- `page` (default: 1)
- `pageSize` (default: 50)

### GET /audit/export

Export audit logs as CSV or JSON.

**Auth:** Required  
**Roles:** OWNER, ADMIN

**Query Parameters:**
- `format` — `csv` or `json` (default: `csv`)
- `from` — Start date
- `to` — End date

---

## Notification Module

Alert management and notification center.

### GET /notifications

List notifications.

**Auth:** Required  
**Roles:** All

**Query Parameters:**
- `status` — Filter by status (UNREAD, READ, ACKNOWLEDGED)
- `severity` — Filter by severity (INFO, WARNING, CRITICAL)
- `type` — Filter by notification type

### PATCH /notifications/:id/acknowledge

Acknowledge a notification.

**Auth:** Required  
**Roles:** All

### POST /notifications/settings

Update notification settings.

**Auth:** Required  
**Roles:** OWNER, ADMIN

---

## Insights Module

AI-powered operational insights and recommendations.

### GET /insights/summary

Get today's operational summary.

**Auth:** Required

**Response (200):**
```json
{
  "data": {
    "date": "2026-07-05T12:00:00.000Z",
    "jobsProcessed": 1200,
    "successRate": 98.5,
    "avgExecutionMs": 1250,
    "peakQueueDepth": 100,
    "workerUptime": 100,
    "retryRate": 5.2,
    "dlqEntries": 3,
    "topWorker": {
      "id": "worker_...",
      "name": "worker-01",
      "completions": 450,
      "errorRate": 1.2
    },
    "slowestQueue": {
      "id": "queue_...",
      "name": "etl-tasks",
      "avgExecutionMs": 8500
    },
    "mostFailedQueue": {
      "id": "queue_...",
      "name": "email-batch",
      "failureRate": 8.5
    },
    "fastestQueue": {
      "id": "queue_...",
      "name": "high-priority",
      "avgWaitMs": 50
    },
    "busiestQueue": {
      "id": "queue_...",
      "name": "standard",
      "throughput": 600
    },
    "recommendations": [
      {
        "type": "SCALE_WORKERS",
        "title": "Scale workers",
        "description": "Queue backlog of 1200 jobs. Consider spawning more workers.",
        "priority": "MEDIUM"
      }
    ]
  }
}
```

### GET /insights/recommendations

Get AI-powered recommendations (uses OpenRouter if configured, otherwise SQL-based).

**Auth:** Required

---

## Dead Letter Queue Module

Manage permanently failed jobs.

### GET /dlq

List DLQ entries.

**Auth:** Required  
**Roles:** All

**Query Parameters:**
- `status` — Filter by status (PENDING_REVIEW, REQUEUED, DISCARDED)
- `queueId` — Filter by queue

### POST /dlq/:id/requeue

Requeue a DLQ entry for reprocessing.

**Auth:** Required  
**Roles:** OWNER, ADMIN

**Request:**
```json
{
  "payload": { "updatedField": "newValue" }
}
```

### POST /dlq/:id/discard

Discard a DLQ entry.

**Auth:** Required  
**Roles:** OWNER, ADMIN

---

## Retry Policy Module

Manage retry policy configurations.

### GET /retry-policies

List retry policies.

**Auth:** Required  
**Roles:** All

### POST /retry-policies

Create a retry policy.

**Auth:** Required  
**Roles:** OWNER, ADMIN

**Request:**
```json
{
  "name": "Default Exponential",
  "strategy": "EXPONENTIAL",
  "maxRetries": 3,
  "baseDelayMs": 1000,
  "maxDelayMs": 3600000,
  "multiplier": 2.0,
  "linearIncrementMs": 1000,
  "jitterEnabled": true
}
```

**Retry Strategies:**
| Strategy | Formula | Use Case |
|---|---|---|
| `FIXED` | `delay = baseDelayMs` | Transient failures with predictable recovery |
| `LINEAR` | `delay = baseDelayMs + (increment × (attempt - 1))` | Failures with proportional recovery |
| `EXPONENTIAL` | `delay = min(baseDelayMs × multiplier^(attempt-1), maxDelayMs)` | General purpose, reduces dependency load |

### GET /retry-policies/:id

Get retry policy details.

**Auth:** Required  
**Roles:** All

### PATCH /retry-policies/:id

Update retry policy.

**Auth:** Required  
**Roles:** OWNER, ADMIN

### DELETE /retry-policies/:id

Delete a retry policy.

**Auth:** Required  
**Roles:** OWNER, ADMIN

---

## WebSocket Endpoints

The WebSocket broker runs on port 3003 with Socket.IO. It exposes 4 namespaces for real-time communication.

### Connection

```javascript
const socket = io('http://localhost:3003/dashboard', {
  auth: { token: '<JWT_ACCESS_TOKEN>' },
  transports: ['websocket', 'polling'],
});
```

### Namespaces

| Namespace | Events | Description |
|---|---|---|
| `/dashboard` | `kpi.updated`, `charts.updated`, `system.health_updated`, `schedule.created`, `schedule.triggered` | Dashboard real-time updates |
| `/jobs` | `job.created`, `job.status_changed`, `job.completed`, `job.failed`, `job.dlq_entry`, `job.retry_scheduled`, `job.requeued`, `jobs.reclaimed` | Job lifecycle events |
| `/workers` | `worker.online`, `worker.offline`, `worker.heartbeat` | Worker status events |
| `/notifications` | `notification.created` | Real-time notifications |

### Client-Side Events

| Event | Direction | Description |
|---|---|---|
| `subscribe` | Client → Server | Subscribe to a room (e.g., `org:{id}:jobs`) |
| `unsubscribe` | Client → Server | Unsubscribe from a room |
| `ping` | Client → Server | Heartbeat (every 30s) |

### Server-Side Events

| Event | Direction | Description |
|---|---|---|
| `connect` | Server → Client | Connection established |
| `disconnect` | Server → Client | Connection lost |
| `connect_error` | Server → Client | Authentication or connection error |

### Room-Based Scoping

Clients are automatically joined to their organization room (`org:{orgId}`). Additional rooms can be subscribed to with the `subscribe` event. Rooms follow the pattern `org:{orgId}:{scope}`.

---

## API Endpoint Summary

| Module | Endpoints | Auth | Roles |
|---|---|---|---|
| Auth | 6 | Mixed | None |
| Organization | 9 | Yes | Varies |
| Project | 5 | Yes | Varies |
| Queue | 9 | Yes | Varies |
| Job | 7 | Yes | Varies |
| Worker | 5 | Yes | All |
| Schedule | 7 | Yes | Varies |
| Dashboard | 5 | Yes | All |
| Audit | 2 | Yes | OWNER, ADMIN |
| Notification | 3 | Yes | Varies |
| Insights | 2 | Yes | All |
| DLQ | 3 | Yes | Varies |
| Retry Policy | 5 | Yes | Varies |
| **Total** | **68** | | |