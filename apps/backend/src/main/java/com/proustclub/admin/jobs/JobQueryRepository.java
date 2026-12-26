package com.proustclub.admin.jobs;

import com.proustclub.admin.jobs.JobExecutionRepository.Job;
import com.proustclub.admin.jobs.JobExecutionRepository.NotificationCounts;
import com.proustclub.admin.jobs.JobExecutionRepository.Result;
import com.proustclub.admin.jobs.JobExecutionRepository.TokenCounts;
import com.proustclub.admin.jobs.JobExecutionView.ExecutionError;
import com.proustclub.admin.jobs.JobExecutionView.ExecutionStatus;
import com.proustclub.admin.jobs.JobExecutionView.TriggerType;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Record;
import org.jooq.Select;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;

import static com.proustclub.jooq.maintenance.Tables.JOB_EXECUTIONS;

@Repository
class JobQueryRepository {
    private static final List<Field<?>> FIELDS = List.of(JOB_EXECUTIONS.ID, JOB_EXECUTIONS.JOB_NAME,
            JOB_EXECUTIONS.TRIGGER_TYPE, JOB_EXECUTIONS.STATUS, JOB_EXECUTIONS.STARTED_AT,
            JOB_EXECUTIONS.FINISHED_AT, JOB_EXECUTIONS.DURATION_MS, JOB_EXECUTIONS.RESULT, JOB_EXECUTIONS.ERROR_CODE);

    private final DSLContext dsl;
    private final ObjectMapper mapper;

    JobQueryRepository(DSLContext dsl, ObjectMapper mapper) {
        this.dsl = dsl;
        this.mapper = mapper;
    }

    // One round trip, with an independent index-backed LIMIT 1 for each latest row.
    Map<String, List<JobExecutionView>> latest() {
        return Arrays.stream(Job.values())
                .flatMap(job -> Stream.of(latest(job, false), latest(job, true)))
                .reduce(Select::union).orElseThrow()
                .fetchGroups(JOB_EXECUTIONS.JOB_NAME, this::view);
    }

    private Select<Record> latest(Job job, boolean successOnly) {
        var condition = JOB_EXECUTIONS.JOB_NAME.eq(job.name);
        if (successOnly) condition = condition.and(JOB_EXECUTIONS.STATUS.eq(DSL.inline("SUCCESS")));
        return dsl.select(FIELDS).from(JOB_EXECUTIONS).where(condition)
                .orderBy(JOB_EXECUTIONS.STARTED_AT.desc(), JOB_EXECUTIONS.ID.desc()).limit(1);
    }

    Optional<JobExecutionView> find(Job job, UUID id) {
        return dsl.select(FIELDS).from(JOB_EXECUTIONS)
                .where(JOB_EXECUTIONS.JOB_NAME.eq(job.name).and(JOB_EXECUTIONS.ID.eq(id)))
                .fetchOptional(this::view);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public JobExecutionPage history(Job job, ExecutionStatus status, TriggerType trigger, Instant from, Instant before,
                                    int page, int size) {
        var condition = job == null ? DSL.noCondition() : JOB_EXECUTIONS.JOB_NAME.eq(job.name);
        if (status != null) condition = condition.and(JOB_EXECUTIONS.STATUS.eq(status.name()));
        if (trigger != null) condition = condition.and(JOB_EXECUTIONS.TRIGGER_TYPE.eq(trigger.name()));
        if (from != null) condition = condition.and(JOB_EXECUTIONS.STARTED_AT.ge(from.atOffset(ZoneOffset.UTC)));
        if (before != null) condition = condition.and(JOB_EXECUTIONS.STARTED_AT.lt(before.atOffset(ZoneOffset.UTC)));

        long total = dsl.fetchCount(JOB_EXECUTIONS, condition);
        long offset = (long) page * size;
        if (offset >= total) return new JobExecutionPage(List.of(), total, page, size);
        var results = dsl.select(FIELDS).from(JOB_EXECUTIONS).where(condition)
                .orderBy(JOB_EXECUTIONS.STARTED_AT.desc(), JOB_EXECUTIONS.ID.desc())
                .limit(size).offset(offset).fetch(this::view);
        return new JobExecutionPage(results, total, page, size);
    }

    private JobExecutionView view(Record row) {
        var status = ExecutionStatus.valueOf(row.get(JOB_EXECUTIONS.STATUS));
        var interrupted = status == ExecutionStatus.INTERRUPTED;
        var closed = row.get(JOB_EXECUTIONS.FINISHED_AT);
        var closedAt = closed == null ? null : closed.toInstant();
        String job = row.get(JOB_EXECUTIONS.JOB_NAME);
        var json = row.get(JOB_EXECUTIONS.RESULT);
        Result result = null;
        if (json != null) {
            result = switch (Job.fromName(job).orElseThrow()) {
                case TOKEN_CLEANUP -> mapper.readValue(json.data(), TokenCounts.class);
                case ADMIN_NOTIFICATION_RETENTION -> mapper.readValue(json.data(), NotificationCounts.class);
            };
        }
        boolean partial = (interrupted || status == ExecutionStatus.FAILED)
                && result instanceof NotificationCounts counts && counts.deletedCount() > 0;
        var error = row.get(JOB_EXECUTIONS.ERROR_CODE);
        return new JobExecutionView(row.get(JOB_EXECUTIONS.ID), job,
                TriggerType.valueOf(row.get(JOB_EXECUTIONS.TRIGGER_TYPE)), status,
                row.get(JOB_EXECUTIONS.STARTED_AT).toInstant(), interrupted ? null : closedAt,
                interrupted ? closedAt : null, row.get(JOB_EXECUTIONS.DURATION_MS), result, partial,
                error == null ? null : ExecutionError.valueOf(error));
    }
}
