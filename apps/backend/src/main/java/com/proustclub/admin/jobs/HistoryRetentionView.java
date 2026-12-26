package com.proustclub.admin.jobs;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;

record HistoryRetentionView(
        String cron,
        String zone,
        @Schema(description = "Theoretical next retention pass in UTC.") Instant nextScheduledAt,
        int retentionDays,
        @Schema(description = "All stored executions, including running ones.") long total,
        @Schema(description = "Rows strictly past retention, before batch limits and lock checks.") long eligible,
        @Schema(description = "Earliest recorded closure, including interruption detection. Null if none.")
        Instant oldestClosedAt) {}
