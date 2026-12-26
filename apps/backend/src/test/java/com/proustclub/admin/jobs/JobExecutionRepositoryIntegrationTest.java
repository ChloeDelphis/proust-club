package com.proustclub.admin.jobs;

import com.proustclub.TestcontainersConfiguration;
import com.proustclub.admin.jobs.JobExecutionRepository.NotificationCounts;
import com.proustclub.admin.jobs.JobExecutionRepository.TokenCounts;
import com.proustclub.jooq.maintenance.tables.records.JobExecutionsRecord;
import org.jooq.DSLContext;
import org.jooq.JSONB;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import static com.proustclub.admin.jobs.JobExecutionRepository.Failure.*;
import static com.proustclub.admin.jobs.JobExecutionRepository.Job.*;
import static com.proustclub.jooq.maintenance.Tables.JOB_EXECUTIONS;
import static com.proustclub.jooq.identity.Tables.USERS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"app.auth.token-cleanup.enabled=false", "app.admin.jobs.retention-days=90"})
@Import(TestcontainersConfiguration.class)
class JobExecutionRepositoryIntegrationTest {

    private static final Instant NOW = Instant.parse("2026-12-20T00:00:00Z");
    private final UUID actor = UUID.randomUUID();

    @Autowired JobExecutionRepository repository;
    @Autowired JobHistoryMaintenance maintenance;
    @Autowired TransactionTemplate transaction;
    @Autowired DSLContext dsl;
    @Autowired ObjectMapper mapper;

    @AfterEach
    void cleanUp() {
        dsl.deleteFrom(JOB_EXECUTIONS).execute();
        dsl.deleteFrom(USERS).where(USERS.UUID.eq(actor)).execute();
    }

    @Test
    void manualSuccessSurvivesAccountDeletionAndLateFailure() {
        insertActor();
        UUID id = repository.startManual(TOKEN_CLEANUP, actor, NOW);
        assertThat(row(id).getTriggeredBy()).isEqualTo(actor);
        var counts = new TokenCounts(2, 3);
        transaction.executeWithoutResult(tx -> repository.succeed(id, NOW.plusMillis(15), 15, counts));
        dsl.deleteFrom(USERS).where(USERS.UUID.eq(actor)).execute();

        assertThat(repository.fail(id, NOW.plusSeconds(1), 1000, PURGE_FAILED)).isFalse();
        var execution = row(id);
        assertThat(execution.getJobName()).isEqualTo("token-cleanup");
        assertThat(execution.getTriggerType()).isEqualTo("MANUAL");
        assertThat(execution.getTriggeredBy()).isNull();
        assertThat(execution.getStatus()).isEqualTo("SUCCESS");
        assertThat(execution.getDurationMs()).isEqualTo(15L);
        assertThat(execution.getFinishedAt().toInstant()).isEqualTo(NOW.plusMillis(15));
        assertThat(mapper.readValue(execution.getResult().data(), TokenCounts.class)).isEqualTo(counts);
    }

    @Test
    void startAndFailureSurviveOuterRollbackButSuccessDoesNot() {
        UUID id = transaction.execute(tx -> {
            UUID started = repository.startScheduled(TOKEN_CLEANUP, NOW);
            repository.succeed(started, NOW, 0, new TokenCounts(0, 0));
            tx.setRollbackOnly();
            return started;
        });
        assertThat(row(id).getStatus()).isEqualTo("RUNNING");
        assertThat(row(id).getTriggerType()).isEqualTo("CRON");
        transaction.executeWithoutResult(tx -> {
            assertThat(repository.fail(id, NOW, 0, PURGE_FAILED)).isTrue();
            tx.setRollbackOnly();
        });
        assertThat(row(id).getStatus()).isEqualTo("FAILED");
        assertThat(row(id).getResult()).isNull();
        assertThat(row(id).getErrorCode()).isEqualTo("PURGE_FAILED");
    }

    @Test
    void invalidHistoryRollsBackBusinessWriteAndPreservesPreviousBatch() {
        insertActor();
        UUID id = repository.startScheduled(ADMIN_NOTIFICATION_RETENTION, NOW);
        var first = new NotificationCounts(500, 1, false);
        transaction.executeWithoutResult(tx -> repository.recordProgress(id, first));
        assertThatThrownBy(() -> transaction.executeWithoutResult(tx -> {
            dsl.deleteFrom(USERS).where(USERS.UUID.eq(actor)).execute();
            repository.succeed(id, NOW, 0, new NotificationCounts(-1, 2, false));
        })).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(dsl.fetchExists(USERS, USERS.UUID.eq(actor))).isTrue();
        assertThat(repository.fail(id, NOW, 0, HISTORY_WRITE_FAILED)).isTrue();
        assertThat(mapper.readValue(row(id).getResult().data(), NotificationCounts.class)).isEqualTo(first);
    }

    @Test
    void rejectsMissingActorInvalidStateUnexpectedPayloadAndWritesOutsideTransaction() {
        assertThatThrownBy(() -> repository.startManual(TOKEN_CLEANUP, actor, NOW))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(dsl.fetchCount(JOB_EXECUTIONS)).isZero();
        UUID id = repository.startScheduled(TOKEN_CLEANUP, NOW);
        assertThatThrownBy(() -> repository.succeed(id, NOW, 0, new TokenCounts(0, 0)))
                .isInstanceOf(IllegalTransactionStateException.class);
        assertThatThrownBy(() -> dsl.update(JOB_EXECUTIONS).set(JOB_EXECUTIONS.STATUS, "FAILED")
                .where(JOB_EXECUTIONS.ID.eq(id)).execute()).isInstanceOf(DataIntegrityViolationException.class);
        transaction.executeWithoutResult(tx -> repository.succeed(id, NOW, 0, new TokenCounts(0, 0)));
        var extra = JSONB.valueOf("""
                {"passwordResetTokensDeleted":0,"emailVerificationTokensDeleted":0,"extra":"unexpected"}
                """);
        assertThatThrownBy(() -> dsl.update(JOB_EXECUTIONS).set(JOB_EXECUTIONS.RESULT, extra)
                .where(JOB_EXECUTIONS.ID.eq(id)).execute()).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> transaction.executeWithoutResult(tx ->
                repository.succeed(id, NOW, 0, new TokenCounts(1, 1)))).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void interruptionIsBoundedPreservesProgressAndSkipsCurrentRuns() {
        UUID old = repository.startScheduled(ADMIN_NOTIFICATION_RETENTION, NOW.minusSeconds(5));
        var first = new NotificationCounts(500, 1, false);
        transaction.executeWithoutResult(tx -> repository.recordProgress(old, first));
        var insert = dsl.insertInto(JOB_EXECUTIONS, JOB_EXECUTIONS.JOB_NAME,
                JOB_EXECUTIONS.TRIGGER_TYPE, JOB_EXECUTIONS.STARTED_AT);
        for (int i = 0; i < 100; i++) {
            insert.values("token-cleanup", "CRON", NOW.minusSeconds(1).atOffset(ZoneOffset.UTC));
        }
        insert.execute();
        UUID current = repository.startScheduled(TOKEN_CLEANUP, NOW);
        assertThat(repository.interruptPreviousBatch(NOW, NOW)).isEqualTo(100);
        assertThat(repository.interruptPreviousBatch(NOW, NOW)).isOne();
        assertThat(repository.interruptPreviousBatch(NOW, NOW)).isZero();
        assertThat(row(current).getStatus()).isEqualTo("RUNNING");
        assertThat(row(old).getStatus()).isEqualTo("INTERRUPTED");
        assertThat(row(old).getDurationMs()).isNull();
        assertThat(row(old).getFinishedAt().toInstant()).isEqualTo(NOW);
        assertThat(mapper.readValue(row(old).getResult().data(), NotificationCounts.class)).isEqualTo(first);
    }

    @Test
    void reconciliationAndRetentionDoNotCreateExecutionsOrReplayPurges() {
        Instant old = Instant.now().minus(100, ChronoUnit.DAYS);
        UUID abandoned = repository.startScheduled(TOKEN_CLEANUP, old);
        UUID closed = repository.startScheduled(ADMIN_NOTIFICATION_RETENTION, old);
        repository.fail(closed, old, 0, PURGE_FAILED);

        maintenance.reconcile();
        maintenance.purgeHistory();

        assertThat(dsl.fetchCount(JOB_EXECUTIONS)).isOne();
        assertThat(row(abandoned).getStatus()).isEqualTo("INTERRUPTED");
    }

    @Test
    void retentionDeletesAtMostFiveHundredRowsPerCall() {
        var old = NOW.minus(100, ChronoUnit.DAYS).atOffset(ZoneOffset.UTC);
        var insert = dsl.insertInto(JOB_EXECUTIONS, JOB_EXECUTIONS.JOB_NAME, JOB_EXECUTIONS.TRIGGER_TYPE,
                JOB_EXECUTIONS.STARTED_AT, JOB_EXECUTIONS.FINISHED_AT, JOB_EXECUTIONS.STATUS, JOB_EXECUTIONS.ERROR_CODE);
        for (int i = 0; i < 501; i++) {
            insert.values("token-cleanup", "CRON", old, old, "INTERRUPTED", "PROCESS_INTERRUPTED");
        }
        insert.execute();
        assertThat(repository.retentionStats(NOW).eligible()).isEqualTo(501);
        assertThat(repository.deleteExpiredBatch(NOW)).isEqualTo(500);
        assertThat(repository.deleteExpiredBatch(NOW)).isOne();
    }

    @Test
    void retentionUsesStrictClosureCutoffAndKeepsRunningRows() {
        Instant cutoff = NOW.minus(90, ChronoUnit.DAYS);
        Instant start = cutoff.minusSeconds(2);
        UUID expired = repository.startScheduled(TOKEN_CLEANUP, start);
        UUID boundary = repository.startScheduled(TOKEN_CLEANUP, start);
        UUID running = repository.startScheduled(TOKEN_CLEANUP, start);
        repository.fail(expired, cutoff.minusSeconds(1), 1000, PURGE_FAILED);
        repository.fail(boundary, cutoff, 2000, PURGE_FAILED);
        var stats = repository.retentionStats(NOW);
        assertThat(stats.total()).isEqualTo(3);
        assertThat(stats.eligible()).isOne();
        assertThat(stats.oldestClosedAt()).isEqualTo(cutoff.minusSeconds(1));
        assertThat(repository.deleteExpiredBatch(NOW)).isOne();
        assertThat(dsl.select(JOB_EXECUTIONS.ID).from(JOB_EXECUTIONS).fetch(JOB_EXECUTIONS.ID))
                .containsExactlyInAnyOrder(boundary, running);
        assertThat(repository.deleteExpiredBatch(NOW)).isZero();
    }

    private JobExecutionsRecord row(UUID id) {
        return dsl.selectFrom(JOB_EXECUTIONS).where(JOB_EXECUTIONS.ID.eq(id)).fetchSingle();
    }

    private void insertActor() {
        dsl.insertInto(USERS).set(USERS.UUID, actor).set(USERS.EMAIL, actor + "@example.test")
                .set(USERS.ROLE, "ADMIN").set(USERS.PASSWORD_HASH, "unused-in-test").execute();
    }
}
