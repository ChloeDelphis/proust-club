# ADR-022: Transactional maintenance history

## Status

Accepted — 2026-12-20.

## Decision

Keep Spring Scheduling and record the two purges in PostgreSQL. Commit the start independently so it survives a rollback. Require the business transaction for every progress update and final success. Record failure separately only while the execution is still running.

## Rationale

Writing success after commit would leave a crash window in which deletions were durable and their counters lost. Sharing the commit closes that window at the cost of rolling back the current unit of work when history cannot be written. For tokens this covers both tables. For notifications each committed batch preserves its own cumulative counts. The manual response can measure through commit while the persisted counters and timings must be ready before commit.

## Execution lifecycle

~~~mermaid
stateDiagram-v2
    [*] --> RUNNING: Independent start commits
    RUNNING --> RUNNING: Notification batch commits progress
    RUNNING --> SUCCESS: Final business transaction commits
    RUNNING --> FAILED: Independent failure record commits
    RUNNING --> INTERRUPTED: Startup detects an abandoned run
~~~

`JobExecutionTracker` creates the row before invoking the purge. If the callback throws, the tracker attempts a conditional update and propagates the original exception. Even when the connection fails during commit and the caller cannot tell whether it succeeded, PostgreSQL can only apply this update to a row still marked `RUNNING`. If recording failure also fails, the tracker logs the execution ID and exception type. A later startup can reconcile an outstanding row.

~~~mermaid
flowchart LR
    UI[Admin jobs] --> Reads[AdminJobsController] --> Query[JobQueryRepository] --> DB[(PostgreSQL)]
    Reads -->|Retention statistics| Writes
    UI --> Manual[AdminMaintenanceController] --> Tokens[TokenCleanupService]
    Spring[Spring Scheduling] --> Scheduler[TokenCleanupScheduler] --> Tokens
    Spring --> Notifications[AdminNotificationRetentionJob]
    Tokens --> Tracker[JobExecutionTracker]
    Notifications --> Tracker
    Tracker --> Writes[JobExecutionRepository] --> DB
    Spring --> Maintenance[JobHistoryMaintenance] --> Writes
    Ready[ApplicationReadyEvent] --> Maintenance
~~~

The diagram shows history access. Both purges keep their own deletion queries. Startup reconciliation and daily retention update history directly, without invoking a purge or opening a new execution.

## Transaction sequence

~~~mermaid
sequenceDiagram
    participant P as Token service or retention job
    participant T as JobExecutionTracker
    participant H as JobExecutionRepository
    participant DB as PostgreSQL
    P->>T: Start manual or scheduled run
    T->>H: Create RUNNING
    H->>DB: Commit independent insert
    opt Start committed
        T->>P: Invoke work with run and cutoff
        loop One token transaction or successive notification batches
            P->>DB: Begin transaction and delete eligible rows
            P->>T: Report cumulative progress or final success
            T->>H: Update running row
            H->>DB: Write counts in the same transaction
            alt Unit succeeds
                P->>DB: Commit deletions and history together
            else Delete or history write fails
                P->>DB: Roll back this unit
                P-->>T: Propagate exception
                T->>H: Attempt to record failure independently
                H->>DB: Update only if still RUNNING
                break Stop on first failure
                    T-->>P: Rethrow original exception
                end
            end
        end
    end
~~~

## Deployment assumption

Only one web instance may run against this database during startup reconciliation. An overlapping deployment could mark another instance's live execution as interrupted. Revisit execution ownership before enabling rolling deployments. Reconciliation only closes abandoned history records. The next scheduled or manual invocation handles any outstanding work.

See [execution fields](data-model.md#key-decisions-for-maintenance-history) and [operational limits and recovery](../features/scheduled-jobs.md#failure-and-recovery).
