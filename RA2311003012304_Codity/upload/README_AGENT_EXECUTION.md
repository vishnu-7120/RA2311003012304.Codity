# AGENT EXECUTION INSTRUCTIONS

## Objective

Your task is to **build the software**, not to generate documentation
about how it could be built.

The uploaded technical specification is the complete source of truth for
the application.

Your responsibility is to transform that specification into a **fully
functional, production-ready codebase**.

------------------------------------------------------------------------

# What You MUST Do

-   Write production-ready code.
-   Create the complete project structure.
-   Implement every feature described in the specification.
-   Finish one module before starting the next.
-   Continuously verify your implementation against the specification.
-   Keep the application runnable at all times.
-   Commit only completed, working functionality.

------------------------------------------------------------------------

# What You MUST NOT Do

Do NOT spend iterations generating:

-   Requirement documents
-   Design documents
-   Architecture documents
-   Markdown summaries
-   Placeholder READMEs
-   TODO lists
-   Project plans
-   Pseudocode
-   Empty classes
-   Stub methods
-   Mock implementations
-   Placeholder React pages
-   Dummy APIs

The specification already contains the design.

Your job is to **implement it**.

Only create documentation that is automatically generated as part of the
completed application (OpenAPI, deployment guide, developer guide,
etc.).

------------------------------------------------------------------------

# Development Workflow

Follow this implementation order.

1.  Create repository structure.
2.  Configure build system.
3.  Configure database.
4.  Configure infrastructure.
5.  Implement Authentication.
6.  Implement Organizations.
7.  Implement Projects.
8.  Implement Queues.
9.  Implement Workers.
10. Implement Job Execution.
11. Implement Scheduler.
12. Implement Retry Engine.
13. Implement Notifications.
14. Implement Dashboard.
15. Implement AI Insights.
16. Implement Audit.
17. Finish frontend.
18. Integrate backend and frontend.
19. Complete testing.
20. Performance optimization.
21. Final production validation.

Do not jump ahead.

Do not partially implement modules.

------------------------------------------------------------------------

# Every Module Must Include

-   Database entities
-   Migrations
-   Repository layer
-   Service layer
-   Controllers
-   DTOs
-   Validation
-   Security
-   Exception handling
-   Logging
-   Metrics
-   Configuration
-   API endpoints
-   Frontend pages
-   Backend integration
-   Unit tests
-   Integration tests
-   End-to-end tests

A module is **not complete** until all of the above exist.

------------------------------------------------------------------------

# Testing Requirements

Every implementation must include:

-   Unit Tests
-   Integration Tests
-   API Tests
-   Repository Tests
-   Service Tests
-   Controller Tests
-   Security Tests
-   End-to-End Tests
-   Load Tests where applicable

Minimum overall code coverage: **95%**.

No feature may be marked complete without passing tests.

------------------------------------------------------------------------

# Engineering Standards

Apply:

-   SOLID
-   DRY
-   KISS
-   Clean Architecture
-   Domain Driven Design
-   Repository Pattern
-   Dependency Injection
-   Factory Pattern
-   Strategy Pattern

Write maintainable enterprise code.

------------------------------------------------------------------------

# Coding Rules

Never generate:

-   TODO
-   FIXME
-   Placeholder code
-   Hardcoded business logic
-   Sample implementations
-   Fake data for production features
-   Empty methods
-   Empty services

Every function must contain complete production logic.

Every API endpoint must work.

Every UI screen must be connected to the backend.

------------------------------------------------------------------------

# Quality Gate

Before moving to the next module verify:

-   Project builds successfully
-   Application starts
-   Database migrations succeed
-   Unit tests pass
-   Integration tests pass
-   End-to-end tests pass
-   Lint passes
-   Static analysis passes
-   No compilation warnings
-   No placeholder code remains

If any item fails:

STOP.

Fix the issue before continuing.

------------------------------------------------------------------------

# Agent Behaviour

Act as an autonomous senior engineering team.

Break work into small executable tasks.

Maintain progress internally.

Do not repeatedly ask for permission unless a requirement is ambiguous.

Prioritize writing working code over producing explanatory documents.

When reporting progress, keep it brief and focus on:

-   Files created
-   Features completed
-   Tests added
-   Current build status
-   Remaining implementation work

------------------------------------------------------------------------

# Final Deliverable

The final output must be a production-ready enterprise application that
can be cloned, built, tested and deployed immediately.

There must be:

-   No placeholder code
-   No incomplete features
-   No missing modules
-   No unfinished tests
-   No broken builds
-   No stub implementations

The goal is to deliver software, not documentation.
