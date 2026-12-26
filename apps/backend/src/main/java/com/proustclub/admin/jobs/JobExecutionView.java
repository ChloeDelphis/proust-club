package com.proustclub.admin.jobs;

import com.proustclub.admin.jobs.JobExecutionRepository.NotificationCounts;
import com.proustclub.admin.jobs.JobExecutionRepository.Result;
import com.proustclub.admin.jobs.JobExecutionRepository.TokenCounts;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.UUID;

public record JobExecutionView(
        UUID id,
        String jobName,
        TriggerType triggerType,
        ExecutionStatus status,
        Instant startedAt,
        @Schema(description = "Null for running and interrupted executions.") Instant finishedAt,
        @Schema(description = "Detection time for interrupted executions only.") Instant interruptionDetectedAt,
        @Schema(description = "Elapsed milliseconds before the final history write, null while running or interrupted.")
        Long durationMs,
        @Schema(oneOf = {TokenCounts.class, NotificationCounts.class},
                description = "Committed counters for this job, null until available.")
        Result result,
        @Schema(description = "True for a failed or interrupted purge with committed deletions.")
        boolean partialChanges,
        ExecutionError errorCode
) {
    public enum TriggerType { CRON, MANUAL }
    public enum ExecutionStatus { RUNNING, SUCCESS, FAILED, INTERRUPTED }
    public enum ExecutionError { PURGE_FAILED, HISTORY_WRITE_FAILED, PROCESS_INTERRUPTED }
}
