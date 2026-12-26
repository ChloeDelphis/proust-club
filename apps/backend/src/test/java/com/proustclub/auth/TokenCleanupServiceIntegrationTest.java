package com.proustclub.auth;

import com.proustclub.TestcontainersConfiguration;
import com.proustclub.admin.jobs.JobExecutionRepository;
import tools.jackson.databind.ObjectMapper;
import com.proustclub.auth.repository.OneTimeTokenRepository;
import com.proustclub.auth.repository.OneTimeTokenTable;
import org.jooq.DSLContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static com.proustclub.auth.repository.OneTimeTokenTable.EMAIL_VERIFICATION;
import static com.proustclub.auth.repository.OneTimeTokenTable.PASSWORD_RESET;
import static com.proustclub.jooq.identity.Tables.USERS;
import static com.proustclub.jooq.maintenance.Tables.JOB_EXECUTIONS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verify;

@SpringBootTest(properties = "app.auth.token-cleanup.enabled=false")
@Import(TestcontainersConfiguration.class)
@ExtendWith(OutputCaptureExtension.class)
class TokenCleanupServiceIntegrationTest {

    private static final OffsetDateTime NOW = OffsetDateTime.parse("2026-04-15T10:00:00Z");
    private static final String COMMITTED = "Token cleanup committed";

    @Autowired TokenCleanupService service;
    @Autowired ObjectMapper mapper;
    @MockitoSpyBean JobExecutionRepository history;
    @Autowired DSLContext dsl;
    @MockitoSpyBean OneTimeTokenRepository repository;
    @TestBean Clock clock;

    private final List<UUID> fixtureUsers = new ArrayList<>();

    static Clock clock() {
        return Clock.fixed(NOW.toInstant(), ZoneOffset.UTC);
    }

    @AfterEach
    void removeFixtures() {
        dsl.deleteFrom(JOB_EXECUTIONS).execute();
        dsl.deleteFrom(USERS).where(USERS.UUID.in(fixtureUsers)).execute();
    }

    @ParameterizedTest
    @EnumSource(OneTimeTokenTable.class)
    void deletesExpiredAndConsumedTokensAndKeepsOnlyUnusedFutureTokens(OneTimeTokenTable table) {
        insertToken(table, NOW.minusSeconds(1), null);
        insertToken(table, NOW, null);
        insertToken(table, NOW.minusSeconds(1), NOW.minusMinutes(1));
        long valid = insertToken(table, NOW.plusSeconds(1), null);
        insertToken(table, NOW.plusSeconds(1), NOW.minusMinutes(1));

        service.cleanupScheduled();

        assertThat(tokenIds(table)).containsExactly(valid);
    }

    @Test
    void canRunOnEmptyTables(CapturedOutput output) {
        assertThat(tokenIds(PASSWORD_RESET)).isEmpty();
        assertThat(tokenIds(EMAIL_VERIFICATION)).isEmpty();

        service.cleanupScheduled();

        assertThat(output.getAll()).contains(COMMITTED + " (passwordResetDeleted=0, emailVerificationDeleted=0)");
    }

    @Test
    void canRunTwice(CapturedOutput output) {
        insertToken(PASSWORD_RESET, NOW, null);
        insertToken(EMAIL_VERIFICATION, NOW, null);

        service.cleanupScheduled();
        assertThat(output.getAll()).contains(COMMITTED + " (passwordResetDeleted=1, emailVerificationDeleted=1)");
        service.cleanupScheduled();

        assertThat(tokenIds(PASSWORD_RESET)).isEmpty();
        assertThat(tokenIds(EMAIL_VERIFICATION)).isEmpty();
        assertThat(output.getAll()).contains(COMMITTED + " (passwordResetDeleted=0, emailVerificationDeleted=0)");
    }

    @Test
    void appliesTheTransactionTimeoutToJdbcStatements() {
        doAnswer(invocation -> {
            int timeout = dsl.connectionResult(connection -> {
                try (var statement = connection.prepareStatement("SELECT 1")) {
                    return statement.getQueryTimeout();
                }
            });
            assertThat(timeout).isBetween(1, 30);
            return invocation.callRealMethod();
        }).when(repository).deleteUnusable(PASSWORD_RESET, NOW);

        service.cleanupScheduled();

        verify(repository).deleteUnusable(PASSWORD_RESET, NOW);
    }

    @Test
    void refusesToDeleteWithoutInitialHistory() {
        long reset = insertToken(PASSWORD_RESET, NOW, null);
        doThrow(new IllegalStateException("History unavailable")).when(history).startScheduled(any(), any());
        assertThatThrownBy(service::cleanupScheduled).isInstanceOf(IllegalStateException.class);
        assertThat(tokenIds(PASSWORD_RESET)).containsExactly(reset);
        assertThat(dsl.fetchCount(JOB_EXECUTIONS)).isZero();
    }

    @Test
    void failureRecordingCannotMaskTheOriginalRollback() {
        long reset = insertToken(PASSWORD_RESET, NOW, null);
        doThrow(new IllegalStateException("Failure recording unavailable")).when(history)
                .fail(any(), any(), anyLong(), any());
        doThrow(new DataAccessResourceFailureException("Delete failed")).when(repository)
                .deleteUnusable(EMAIL_VERIFICATION, NOW);

        assertThatThrownBy(service::cleanupScheduled).isInstanceOf(DataAccessResourceFailureException.class);
        assertThat(tokenIds(PASSWORD_RESET)).containsExactly(reset);
        assertThat(dsl.selectFrom(JOB_EXECUTIONS).fetchSingle().getStatus()).isEqualTo("RUNNING");
    }

    @Test
    void rollsBackTheFirstDeleteWhenTheSecondFails(CapturedOutput output) {
        long reset = insertToken(PASSWORD_RESET, NOW.plusSeconds(1), NOW.minusMinutes(1));
        long verification = insertToken(EMAIL_VERIFICATION, NOW, null);
        doAnswer(invocation -> {
            assertThat(tokenIds(PASSWORD_RESET)).doesNotContain(reset);
            throw new DataAccessResourceFailureException("Simulated failure of the second delete");
        }).when(repository).deleteUnusable(EMAIL_VERIFICATION, NOW);

        assertThatThrownBy(() -> service.cleanupScheduled())
                .isInstanceOf(DataAccessResourceFailureException.class);

        assertThat(tokenIds(PASSWORD_RESET)).contains(reset);
        assertThat(tokenIds(EMAIL_VERIFICATION)).contains(verification);
        assertThat(output.getAll()).doesNotContain(COMMITTED);
    }

    @Test
    void logsDeletionCountsOnlyAfterTheTransactionCommits(CapturedOutput output) {
        long reset = insertToken(PASSWORD_RESET, NOW, null);
        long verification = insertToken(EMAIL_VERIFICATION, NOW, null);
        insertToken(EMAIL_VERIFICATION, NOW, null);

        beforeCommit(() -> {
            assertThat(tokenIds(PASSWORD_RESET)).doesNotContain(reset);
            assertThat(tokenIds(EMAIL_VERIFICATION)).doesNotContain(verification);
            assertThat(output.getAll()).doesNotContain(COMMITTED);
        });

        var result = service.cleanupScheduled();

        assertThat(tokenIds(PASSWORD_RESET)).isEmpty();
        assertThat(tokenIds(EMAIL_VERIFICATION)).isEmpty();
        assertThat(output.getAll()).contains(COMMITTED + " (passwordResetDeleted=1, emailVerificationDeleted=2)");
        assertThat(result.totalDeleted()).isEqualTo(3);
        var execution = dsl.selectFrom(JOB_EXECUTIONS).fetchSingle();
        assertThat(execution.getTriggerType()).isEqualTo("CRON");
        assertThat(execution.getStatus()).isEqualTo("SUCCESS");
        assertThat(mapper.readValue(execution.getResult().data(), JobExecutionRepository.TokenCounts.class))
                .isEqualTo(new JobExecutionRepository.TokenCounts(1, 2));
    }

    @Test
    void doesNotReturnSuccessOrLogCountsWhenCommitPhaseRollsBack(CapturedOutput output) {
        long reset = insertToken(PASSWORD_RESET, NOW, null);
        long verification = insertToken(EMAIL_VERIFICATION, NOW, null);

        beforeCommit(() -> {
            assertThat(tokenIds(PASSWORD_RESET)).doesNotContain(reset);
            assertThat(tokenIds(EMAIL_VERIFICATION)).doesNotContain(verification);
            throw new DataAccessResourceFailureException("Simulated failure before commit");
        });

        assertThatThrownBy(() -> service.cleanupManually(fixtureUsers.getFirst()))
                .isInstanceOf(DataAccessResourceFailureException.class);
        var execution = dsl.selectFrom(JOB_EXECUTIONS).fetchSingle();
        assertThat(execution.getStatus()).isEqualTo("FAILED");
        assertThat(execution.getResult()).isNull();
        assertThat(tokenIds(PASSWORD_RESET)).contains(reset);
        assertThat(tokenIds(EMAIL_VERIFICATION)).contains(verification);
        assertThat(output.getAll()).doesNotContain(COMMITTED);
    }

    @Test
    void overlappingScheduledAndManualRunsCountEachDeletedRowOnce() throws Exception {
        insertToken(PASSWORD_RESET, NOW, null);
        insertToken(EMAIL_VERIFICATION, NOW, null);
        var firstDeleteFinished = new CountDownLatch(1);
        var secondRunStarted = new CountDownLatch(1);
        var invocations = new AtomicInteger();
        doAnswer(invocation -> {
            if (invocations.incrementAndGet() == 1) {
                var deleted = invocation.callRealMethod();
                firstDeleteFinished.countDown();
                assertThat(secondRunStarted.await(5, TimeUnit.SECONDS)).isTrue();
                return deleted;
            }
            secondRunStarted.countDown();
            return invocation.callRealMethod();
        }).when(repository).deleteUnusable(PASSWORD_RESET, NOW);

        try (var workers = Executors.newFixedThreadPool(2)) {
            var scheduled = workers.submit(() -> service.cleanupScheduled());
            assertThat(firstDeleteFinished.await(5, TimeUnit.SECONDS)).isTrue();
            var manual = workers.submit(() -> service.cleanupManually(fixtureUsers.getFirst()));

            assertThat(scheduled.get(5, TimeUnit.SECONDS).totalDeleted()).isEqualTo(2);
            assertThat(manual.get(5, TimeUnit.SECONDS).totalDeleted()).isZero();
        }
        assertThat(tokenIds(PASSWORD_RESET)).isEmpty();
        assertThat(tokenIds(EMAIL_VERIFICATION)).isEmpty();
    }

    private void beforeCommit(Runnable check) {
        doAnswer(invocation -> {
            var deleted = invocation.callRealMethod();
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void beforeCommit(boolean readOnly) {
                    check.run();
                }
            });
            return deleted;
        }).when(repository).deleteUnusable(EMAIL_VERIFICATION, NOW);
    }

    private long insertToken(OneTimeTokenTable table, OffsetDateTime expiresAt, OffsetDateTime usedAt) {
        UUID userId = UUID.randomUUID();
        dsl.insertInto(USERS)
                .set(USERS.UUID, userId)
                .set(USERS.EMAIL, userId + "@example.test")
                .set(USERS.PASSWORD_HASH, "unused-in-test")
                .execute();
        fixtureUsers.add(userId);

        return dsl.insertInto(table.table)
                .set(table.userId, userId)
                .set(table.tokenHash, UUID.randomUUID().toString())
                .set(table.expiresAt, expiresAt)
                .set(table.usedAt, usedAt)
                .set(table.createdAt, NOW.minusHours(1))
                .returningResult(table.id)
                .fetchSingle()
                .value1();
    }

    private List<Long> tokenIds(OneTimeTokenTable table) {
        return dsl.select(table.id).from(table.table).fetch(table.id);
    }
}
