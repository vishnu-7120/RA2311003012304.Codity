# FlowForge Entity-Relationship Diagram

> **Version:** 2.0 Enterprise  
> **Last updated:** July 2026

---

## Overview

The database schema follows a hierarchical ownership pattern from **Organization** down to individual **Jobs**, with **Workers** operating independently across queues.

---

## Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ OrganizationMember : "belongs to"
    Organization ||--o{ OrganizationMember : "has members"
    Organization ||--o{ Project : "owns"
    Organization ||--o{ AuditLog : "generates"
    Organization ||--o{ Notification : "receives"
    User ||--o{ AuditLog : "performs"
    User ||--o{ DashboardLayout : "owns"
    User ||--o{ RefreshToken : "has"
    
    Project ||--o{ Queue : "contains"
    
    Queue ||--o{ Job : "holds"
    Queue ||--o{ ScheduledJob : "has schedules"
    Queue }o--|| RetryPolicy : "references"
    
    Job ||--o{ JobExecution : "has attempts"
    Job ||--o|| DeadLetterQueue : "may route to"
    Worker ||--o{ JobExecution : "executes"
    
    User {
        string id PK
        string email UK
        string passwordHash
        string firstName
        string lastName
        string status "ACTIVE | SUSPENDED | PENDING_VERIFICATION"
        datetime createdAt
        datetime updatedAt
        datetime lastLoginAt
        string createdBy
        string ipAddress
        string browser
        string correlationId
    }
    
    Organization {
        string id PK
        string name
        string slug UK
        string description
        string ownerId FK
        string status "ACTIVE | SUSPENDED | ARCHIVED"
        string settings "JSON"
        datetime createdAt
        datetime updatedAt
    }
    
    OrganizationMember {
        string id PK
        string organizationId FK
        string userId FK
        string role "OWNER | ADMIN | MEMBER | VIEWER"
        datetime joinedAt
    }
    
    Project {
        string id PK
        string organizationId FK
        string name
        string slug
        string description
        string status "ACTIVE | ARCHIVED"
        string configuration "JSON"
        datetime createdAt
        datetime updatedAt
    }
    
    Queue {
        string id PK
        string projectId FK
        string name
        int priority
        int concurrency
        int timeoutSeconds
        string status "ACTIVE | PAUSED"
        string retryPolicyId FK
        int maxRetries
        boolean deadLetterEnabled
        int rateLimitPerMinute
        int alertThresholdDepth
        float alertThresholdErrorRate
        int peakQueueSize
        int jobsProcessedToday
    }
    
    RetryPolicy {
        string id PK
        string name
        string strategy "FIXED | LINEAR | EXPONENTIAL"
        int maxRetries
        int baseDelayMs
        int maxDelayMs
        float multiplier
        int linearIncrementMs
        boolean jitterEnabled
    }
    
    Job {
        string id PK
        string queueId FK
        string type "IMMEDIATE | DELAYED | SCHEDULED | RECURRING | BATCH"
        string status "DRAFT | QUEUED | SCHEDULED | CLAIMED | RUNNING | COMPLETED | FAILED | CANCELLED"
        int priority
        string payload "JSON"
        string result "JSON"
        string errorMessage
        datetime scheduledAt
        string claimedBy
        datetime claimedAt
        datetime startedAt
        datetime completedAt
        int attemptCount
        int maxAttempts
        int waitTimeMs
        int version "Optimistic lock"
        string correlationId
    }
    
    JobExecution {
        string id PK
        string jobId FK
        string workerId FK
        string status "RUNNING | COMPLETED | FAILED"
        datetime startedAt
        datetime completedAt
        int durationMs
        string output "JSON"
        string error "JSON"
    }
    
    Worker {
        string id PK
        string name UK
        string hostname
        string status "ONLINE | OFFLINE | SHUTTING_DOWN"
        int maxConcurrency
        int currentLoad
        string version
        string metadata "JSON"
        datetime lastHeartbeatAt
        datetime registeredAt
        float cpuUsage
        float memoryUsage
        string tags
    }
    
    ScheduledJob {
        string id PK
        string queueId FK
        string name
        string cronExpression
        datetime scheduledAt
        int intervalMs
        string payload "JSON"
        string timezone
        string status "ACTIVE | PAUSED | DISABLED"
        datetime nextRunAt
        datetime lastRunAt
    }
    
    DeadLetterQueue {
        string id PK
        string jobId FK
        datetime failedAt
        string errorMessage
        string stackTrace
        int attemptCount
        string status "PENDING_REVIEW | REQUEUED | DISCARDED"
    }
    
    AuditLog {
        int id PK "Auto-increment"
        string organizationId FK
        string actorId FK
        string action
        string resourceType
        string resourceId
        string details "JSON"
        string ipAddress
        string browser
        string correlationId
        datetime createdAt
    }
    
    Notification {
        string id PK
        string organizationId FK
        string userId FK
        string type "WORKER_OFFLINE | DLQ_OVERFLOW | QUEUE_OVERFLOW | etc."
        string severity "INFO | WARNING | CRITICAL"
        string title
        string message
        string status "UNREAD | READ | ACKNOWLEDGED"
        string metadata "JSON"
        datetime acknowledgedAt
        string acknowledgedBy
    }
    
    DashboardLayout {
        string id PK
        string userId FK
        string name
        string configuration "JSON"
        boolean isDefault
    }
    
    RefreshToken {
        string id PK
        string userId FK
        string token UK
        datetime expiresAt
        datetime revokedAt
        string ipAddress
        string browser
    }
```

---

## Entity Relationships

| Entity A | Relationship | Entity B | Description |
|---|---|---|---|
| **User** | 1 → * | **OrganizationMember** | A user can belong to multiple organizations |
| **Organization** | 1 → * | **OrganizationMember** | An organization has multiple members |
| **Organization** | 1 → * | **Project** | An organization owns multiple projects |
| **Organization** | 1 → * | **AuditLog** | An organization generates audit entries |
| **Organization** | 1 → * | **Notification** | An organization receives notifications |
| **Project** | 1 → * | **Queue** | A project contains multiple queues |
| **Queue** | 1 → * | **Job** | A queue holds multiple jobs |
| **Queue** | * → 1 | **RetryPolicy** | A queue references one retry policy |
| **Queue** | 1 → * | **ScheduledJob** | A queue has multiple scheduled job definitions |
| **Worker** | 1 → * | **JobExecution** | A worker executes multiple job attempts |
| **Job** | 1 → * | **JobExecution** | A job has multiple execution attempts |
| **Job** | 1 → 0..1 | **DeadLetterQueue** | A failed job may be routed to DLQ |
| **User** | 1 → * | **AuditLog** | A user generates many audit entries |
| **User** | 1 → 0..* | **DashboardLayout** | A user has saved dashboard layouts |
| **User** | 1 → * | **RefreshToken** | A user has multiple refresh tokens |

---

## Key Constraints

| Constraint | Scope | Implementation |
|---|---|---|
| `Organization.slug` | Globally unique | `@@unique` on `slug` |
| `Project.slug` | Unique within organization | `@@unique([organizationId, slug])` |
| `Queue.name` | Unique within project | `@@unique([projectId, name])` |
| `Worker.name` | Globally unique | `@@unique` on `name` |
| `OrganizationMember` | Per-membership unique | `@@unique([organizationId, userId])` |
| `RefreshToken.token` | Globally unique | `@@unique` on `token` |
| `User.email` | Globally unique | `@@unique` on `email` |

---

## Indexes

| Table | Index Fields | Purpose |
|---|---|---|
| `jobs` | `(queueId, status)` | Queue-scoped job queries |
| `jobs` | `(status, scheduledAt)` | Due job polling |
| `jobs` | `(claimedBy)` | Worker orphan reclaim |
| `job_executions` | `(jobId)` | Execution history lookups |
| `job_executions` | `(workerId)` | Worker execution history |
| `audit_logs` | `(organizationId, createdAt)` | Org-scoped audit queries |
| `audit_logs` | `(actorId)` | User action history |
| `audit_logs` | `(correlationId)` | Distributed tracing |
| `audit_logs` | `(resourceType, resourceId)` | Resource-scoped lookups |
| `scheduled_jobs` | `(status, nextRunAt)` | Scheduler polling |
| `dead_letter_queue` | `(status)` | DLQ status queries |
| `notifications` | `(organizationId, status)` | Org notification queries |
| `notifications` | `(userId, status)` | User notification queries |
| `dashboard_layouts` | `(userId)` | User layout lookups |
| `refresh_tokens` | `(userId)` | User token lookups |

---

## Physical Schema

The actual Prisma schema is defined in `prisma/schema.prisma`. It uses SQLite for development and PostgreSQL for production. The key difference is that PostgreSQL supports `SELECT FOR UPDATE SKIP LOCKED` for contention-free job claiming, while SQLite uses optimistic concurrency with a version field.

### Model Count: 15

1. User
2. Organization
3. OrganizationMember
4. Project
5. Queue
6. RetryPolicy
7. Job
8. JobExecution
9. Worker
10. ScheduledJob
11. DeadLetterQueue
12. AuditLog
13. Notification
14. DashboardLayout
15. RefreshToken