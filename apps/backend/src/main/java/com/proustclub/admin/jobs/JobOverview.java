package com.proustclub.admin.jobs;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;

public record JobOverview(
        String jobName,
        String nameKey,
        String descriptionKey,
        boolean schedulingEnabled,
        String cron,
        String zone,
        @Schema(description = "Theoretical next cron occurrence in UTC. Actual scheduling may differ.")
        Instant nextScheduledAt,
        boolean manualAllowed,
        @Schema(description = "Latest retained execution, null when no history remains.") JobExecutionView lastExecution,
        @Schema(description = "Latest retained success, null if unavailable.") JobExecutionView lastSuccessfulExecution
) {}
