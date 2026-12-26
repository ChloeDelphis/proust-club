CREATE SCHEMA IF NOT EXISTS maintenance;

CREATE TABLE maintenance.job_executions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_name     VARCHAR(48) NOT NULL CHECK (job_name IN ('token-cleanup', 'admin-notification-retention')),
    trigger_type VARCHAR(8) NOT NULL CHECK (trigger_type IN ('CRON', 'MANUAL')),
    triggered_by UUID REFERENCES identity.users(uuid) ON DELETE SET NULL,
    status       VARCHAR(16) NOT NULL DEFAULT 'RUNNING',
    started_at   TIMESTAMPTZ NOT NULL,
    finished_at  TIMESTAMPTZ,
    duration_ms  BIGINT CHECK (duration_ms >= 0),
    result       JSONB,
    error_code   VARCHAR(32),

    -- A manual actor can disappear when the account is deleted.
    CHECK (trigger_type = 'MANUAL' OR triggered_by IS NULL),
    CHECK (finished_at >= started_at),
    CONSTRAINT job_execution_state CHECK (
        (status = 'RUNNING' AND finished_at IS NULL AND duration_ms IS NULL AND error_code IS NULL)
        OR (status = 'SUCCESS' AND finished_at IS NOT NULL AND duration_ms IS NOT NULL
            AND result IS NOT NULL AND error_code IS NULL)
        OR (status = 'FAILED' AND finished_at IS NOT NULL AND duration_ms IS NOT NULL
            AND error_code IS NOT NULL AND error_code IN ('PURGE_FAILED', 'HISTORY_WRITE_FAILED'))
        OR (status = 'INTERRUPTED' AND finished_at IS NOT NULL AND duration_ms IS NULL
            AND error_code IS NOT NULL AND error_code = 'PROCESS_INTERRUPTED')
    ),
    CONSTRAINT job_execution_result CHECK (result IS NULL OR (
        jsonb_typeof(result) = 'object' AND (
            (job_name = 'token-cleanup' AND status = 'SUCCESS'
             AND result ?& ARRAY['passwordResetTokensDeleted', 'emailVerificationTokensDeleted']
             AND result - ARRAY['passwordResetTokensDeleted', 'emailVerificationTokensDeleted'] = '{}'::jsonb
             AND (result -> 'passwordResetTokensDeleted')::text ~ '^[0-9]+$'
             AND (result -> 'emailVerificationTokensDeleted')::text ~ '^[0-9]+$')
            OR
            (job_name = 'admin-notification-retention'
             AND result ?& ARRAY['deletedCount', 'batches', 'batchLimitReached']
             AND result - ARRAY['deletedCount', 'batches', 'batchLimitReached'] = '{}'::jsonb
             AND (result -> 'deletedCount')::text ~ '^[0-9]+$'
             AND (result -> 'batches')::text ~ '^[1-9][0-9]*$'
             AND jsonb_typeof(result -> 'batchLimitReached') = 'boolean')
        )
    ))
);

CREATE INDEX job_executions_history_idx ON maintenance.job_executions (job_name, started_at DESC, id DESC);
CREATE INDEX job_executions_success_idx ON maintenance.job_executions (job_name, started_at DESC, id DESC)
    WHERE status = 'SUCCESS';
CREATE INDEX job_executions_retention_idx ON maintenance.job_executions (finished_at, id)
    WHERE finished_at IS NOT NULL;
