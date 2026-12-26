package com.proustclub.admin.jobs;

import com.proustclub.admin.jobs.JobExecutionRepository.Job;
import com.proustclub.admin.jobs.JobExecutionView.ExecutionStatus;
import com.proustclub.admin.jobs.JobExecutionView.TriggerType;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping(value = "/api/admin/jobs", produces = "application/json")
@ApiResponse(responseCode = "401", description = "Admin session required",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
@ApiResponse(responseCode = "403", description = "Admin role required",
        content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
class AdminJobsController {

    private final JobQueryRepository repository;
    private final JobExecutionRepository history;
    private final JobSchedules schedules;
    private final Clock clock;

    AdminJobsController(JobQueryRepository repository, JobExecutionRepository history, JobSchedules schedules, Clock clock) {
        this.repository = repository;
        this.history = history;
        this.schedules = schedules;
        this.clock = clock;
    }

    @GetMapping
    @ApiResponse(responseCode = "200", description = "Configured jobs", useReturnTypeSchema = true)
    @Operation(summary = "List maintenance jobs, including disabled schedules and jobs without retained history")
    List<JobOverview> listJobs() {
        var now = clock.instant();
        var latest = repository.latest();
        return Arrays.stream(Job.values())
                .map(job -> overview(job, now, latest.getOrDefault(job.name, List.of())))
                .toList();
    }

    private JobOverview overview(Job job, Instant now, List<JobExecutionView> rows) {
        var schedule = schedules.forJob(job);
        var success = rows.stream().filter(row -> row.status() == ExecutionStatus.SUCCESS).findFirst().orElse(null);
        // UNION removes the duplicate when the latest execution is itself the latest success.
        var last = rows.stream().filter(row -> row.status() != ExecutionStatus.SUCCESS).findFirst().orElse(success);
        String key = "adminJobs." + job.name;
        return new JobOverview(job.name, key + ".name", key + ".description", schedule.enabled(),
                schedule.cron(), schedule.zone(), schedule.nextAfter(now), job.manualAllowed, last, success);
    }

    @GetMapping("/retention")
    @ApiResponse(responseCode = "200", description = "Retention schedule and current counts", useReturnTypeSchema = true)
    @Operation(summary = "Read execution history retention statistics without triggering cleanup")
    HistoryRetentionView getHistoryRetention() {
        var now = clock.instant();
        var stats = history.retentionStats(now);
        var schedule = JobSchedules.HISTORY;
        return new HistoryRetentionView(schedule.cron(), schedule.zone(), schedule.nextAfter(now),
                stats.retentionDays(), stats.total(), stats.eligible(), stats.oldestClosedAt());
    }

    @GetMapping("/executions")
    @ApiResponse(responseCode = "200", description = "Matching executions across all jobs", useReturnTypeSchema = true)
    @Operation(summary = "List all jobs' executions by descending start time and UUID")
    @ApiResponse(responseCode = "400", description = "Invalid filter, period or pagination",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    JobExecutionPage listAllExecutions(
            @RequestParam(required = false) ExecutionStatus status,
            @RequestParam(required = false) TriggerType triggerType,
            @Parameter(description = "Inclusive start instant") @RequestParam(required = false) Instant startedFrom,
            @Parameter(description = "Exclusive upper bound on start time") @RequestParam(required = false) Instant startedBefore,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "10") @Min(1) @Max(20) int size) {
        return historyPage(null, status, triggerType, startedFrom, startedBefore, page, size);
    }

    @GetMapping("/{jobName}/executions")
    @ApiResponse(responseCode = "200", description = "Matching executions", useReturnTypeSchema = true)
    @Operation(summary = "List executions by descending start time and UUID")
    @ApiResponse(responseCode = "400", description = "Invalid filter, period or pagination",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "404", description = "Unknown job",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    JobExecutionPage listExecutions(
            @PathVariable String jobName,
            @RequestParam(required = false) ExecutionStatus status,
            @RequestParam(required = false) TriggerType triggerType,
            @Parameter(description = "Inclusive start instant") @RequestParam(required = false) Instant startedFrom,
            @Parameter(description = "Exclusive upper bound on start time") @RequestParam(required = false) Instant startedBefore,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "10") @Min(1) @Max(20) int size) {
        return historyPage(jobName, status, triggerType, startedFrom, startedBefore, page, size);
    }

    private JobExecutionPage historyPage(String jobName, ExecutionStatus status, TriggerType triggerType,
                                         Instant startedFrom, Instant startedBefore, int page, int size) {
        if (startedFrom != null && startedBefore != null && !startedFrom.isBefore(startedBefore)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid execution period.");
        }
        return repository.history(jobName == null ? null : resolve(jobName), status, triggerType, startedFrom, startedBefore, page, size);
    }

    @GetMapping("/{jobName}/executions/{executionId}")
    @ApiResponse(responseCode = "200", description = "Execution detail", useReturnTypeSchema = true)
    @Operation(summary = "Read an execution and its committed counters")
    @ApiResponse(responseCode = "400", description = "Invalid execution UUID",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "404", description = "Job or execution not found",
            content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ProblemDetail.class)))
    JobExecutionView getExecution(@PathVariable String jobName, @PathVariable UUID executionId) {
        return repository.find(resolve(jobName), executionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Execution not found."));
    }

    private static Job resolve(String name) {
        return Job.fromName(name)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Job not found."));
    }
}
