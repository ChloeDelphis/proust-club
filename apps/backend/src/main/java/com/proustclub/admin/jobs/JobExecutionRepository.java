package com.proustclub.admin.jobs;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import org.jooq.impl.DSL;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import static com.proustclub.jooq.maintenance.Tables.JOB_EXECUTIONS;
import static org.springframework.transaction.annotation.Propagation.MANDATORY;
import static org.springframework.transaction.annotation.Propagation.REQUIRES_NEW;

@Repository
public class JobExecutionRepository {

    public enum Job {
        TOKEN_CLEANUP("token-cleanup", true),
        ADMIN_NOTIFICATION_RETENTION("admin-notification-retention", false);

        final String name;
        final boolean manualAllowed;

        Job(String name, boolean manualAllowed) {
            this.name = name;
            this.manualAllowed = manualAllowed;
        }

        static Optional<Job> fromName(String name) {
            return Arrays.stream(values()).filter(job -> job.name.equals(name)).findFirst();
        }
    }

    public enum Failure { PURGE_FAILED, HISTORY_WRITE_FAILED }

    public sealed interface Result permits TokenCounts, NotificationCounts {}
    public record TokenCounts(int passwordResetTokensDeleted, int emailVerificationTokensDeleted) implements Result {}
    public record NotificationCounts(int deletedCount, int batches, boolean batchLimitReached) implements Result {}

    private final DSLContext dsl;
    private final ObjectMapper mapper;
    private final int retentionDays;

    public JobExecutionRepository(DSLContext dsl, ObjectMapper mapper,
            @Value("${app.admin.jobs.retention-days:90}") int retentionDays) {
        if (retentionDays < 1) throw new IllegalArgumentException("Job history retention must be positive.");
        this.dsl = dsl;
        this.mapper = mapper;
        this.retentionDays = retentionDays;
    }

    @Transactional(propagation = REQUIRES_NEW, timeout = 5)
    public UUID startScheduled(Job job, Instant startedAt) {
        return insert(job, "CRON", null, startedAt);
    }

    @Transactional(propagation = REQUIRES_NEW, timeout = 5)
    public UUID startManual(Job job, UUID adminId, Instant startedAt) {
        return insert(job, "MANUAL", Objects.requireNonNull(adminId), startedAt);
    }

    private UUID insert(Job job, String trigger, UUID actor, Instant startedAt) {
        return dsl.insertInto(JOB_EXECUTIONS)
                .set(JOB_EXECUTIONS.JOB_NAME, job.name)
                .set(JOB_EXECUTIONS.TRIGGER_TYPE, trigger)
                .set(JOB_EXECUTIONS.TRIGGERED_BY, actor)
                .set(JOB_EXECUTIONS.STARTED_AT, utc(startedAt))
                .returningResult(JOB_EXECUTIONS.ID)
                .fetchSingle(JOB_EXECUTIONS.ID);
    }

    @Transactional(propagation = MANDATORY)
    public void recordProgress(UUID id, NotificationCounts counts) {
        int updated = dsl.update(JOB_EXECUTIONS)
                .set(JOB_EXECUTIONS.RESULT, json(counts))
                .where(JOB_EXECUTIONS.ID.eq(id).and(JOB_EXECUTIONS.STATUS.eq("RUNNING")))
                .execute();
        requireRunning(updated);
    }

    @Transactional(propagation = MANDATORY)
    public void succeed(UUID id, Instant finishedAt, long durationMs, Result counts) {
        int updated = dsl.update(JOB_EXECUTIONS)
                .set(JOB_EXECUTIONS.STATUS, "SUCCESS")
                .set(JOB_EXECUTIONS.FINISHED_AT, utc(finishedAt))
                .set(JOB_EXECUTIONS.DURATION_MS, durationMs)
                .set(JOB_EXECUTIONS.RESULT, json(counts))
                .where(JOB_EXECUTIONS.ID.eq(id).and(JOB_EXECUTIONS.STATUS.eq("RUNNING")))
                .execute();
        requireRunning(updated);
    }

    private static void requireRunning(int updated) {
        if (updated != 1) throw new IllegalStateException("Expected a running job execution.");
    }

    // A commit may already have succeeded even if its acknowledgement was lost.
    @Transactional(propagation = REQUIRES_NEW, timeout = 5)
    public boolean fail(UUID id, Instant finishedAt, long durationMs, Failure failure) {
        return dsl.update(JOB_EXECUTIONS)
                .set(JOB_EXECUTIONS.STATUS, "FAILED")
                .set(JOB_EXECUTIONS.FINISHED_AT, utc(finishedAt))
                .set(JOB_EXECUTIONS.DURATION_MS, durationMs)
                .set(JOB_EXECUTIONS.ERROR_CODE, failure.name())
                .where(JOB_EXECUTIONS.ID.eq(id).and(JOB_EXECUTIONS.STATUS.eq("RUNNING")))
                .execute() == 1;
    }

    // Only safe when the previous instance has stopped. Use a fixed startup cutoff across batches.
    @Transactional(timeout = 5)
    public int interruptPreviousBatch(Instant startup, Instant detectedAt) {
        var ids = dsl.select(JOB_EXECUTIONS.ID).from(JOB_EXECUTIONS)
                .where(JOB_EXECUTIONS.STATUS.eq("RUNNING").and(JOB_EXECUTIONS.STARTED_AT.lt(utc(startup))))
                .orderBy(JOB_EXECUTIONS.STARTED_AT, JOB_EXECUTIONS.ID)
                .limit(100).forUpdate().skipLocked()
                .fetch(JOB_EXECUTIONS.ID);
        if (ids.isEmpty()) return 0;
        return dsl.update(JOB_EXECUTIONS)
                .set(JOB_EXECUTIONS.STATUS, "INTERRUPTED")
                .set(JOB_EXECUTIONS.FINISHED_AT, utc(detectedAt))
                .set(JOB_EXECUTIONS.ERROR_CODE, "PROCESS_INTERRUPTED")
                .where(JOB_EXECUTIONS.ID.in(ids).and(JOB_EXECUTIONS.STATUS.eq("RUNNING")))
                .execute();
    }

    record RetentionStats(long total, long eligible, Instant oldestClosedAt, int retentionDays) {}

    private Condition expiredAt(Instant now) {
        return JOB_EXECUTIONS.FINISHED_AT.lt(utc(now).minusDays(retentionDays));
    }

    RetentionStats retentionStats(Instant now) {
        var row = dsl.select(DSL.count().cast(Long.class),
                        DSL.count().filterWhere(expiredAt(now)).cast(Long.class),
                        DSL.min(JOB_EXECUTIONS.FINISHED_AT))
                .from(JOB_EXECUTIONS)
                .fetchSingle();
        return new RetentionStats(row.value1(), row.value2(),
                row.value3() == null ? null : row.value3().toInstant(), retentionDays);
    }

    @Transactional(timeout = 5)
    public int deleteExpiredBatch(Instant now) {
        var ids = dsl.select(JOB_EXECUTIONS.ID).from(JOB_EXECUTIONS)
                .where(expiredAt(now))
                .orderBy(JOB_EXECUTIONS.FINISHED_AT, JOB_EXECUTIONS.ID)
                .limit(500).forUpdate().skipLocked()
                .fetch(JOB_EXECUTIONS.ID);
        if (ids.isEmpty()) return 0;
        return dsl.deleteFrom(JOB_EXECUTIONS).where(JOB_EXECUTIONS.ID.in(ids)).execute();
    }

    private JSONB json(Result counts) {
        return JSONB.valueOf(mapper.writeValueAsString(counts));
    }

    private static OffsetDateTime utc(Instant time) {
        return time.atOffset(ZoneOffset.UTC);
    }
}
