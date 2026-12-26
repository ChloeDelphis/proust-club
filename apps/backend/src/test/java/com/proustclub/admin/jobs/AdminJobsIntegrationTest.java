package com.proustclub.admin.jobs;

import com.proustclub.TestcontainersConfiguration;
import com.proustclub.admin.jobs.JobExecutionRepository.NotificationCounts;
import com.proustclub.admin.jobs.JobExecutionRepository.TokenCounts;
import org.jooq.DSLContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.UUID;

import static com.proustclub.admin.jobs.JobExecutionRepository.Failure.PURGE_FAILED;
import static com.proustclub.admin.jobs.JobExecutionRepository.Job.*;
import static com.proustclub.jooq.maintenance.Tables.JOB_EXECUTIONS;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"app.auth.token-cleanup.enabled=false", "spring.mvc.problemdetails.enabled=true"})
@Import(TestcontainersConfiguration.class)
@AutoConfigureMockMvc
// Backdated fixtures must stay RUNNING until the test explicitly reconciles them.
@MockitoBean(types = JobHistoryMaintenance.class, enforceOverride = true)
class AdminJobsIntegrationTest {
    private static final String JOBS = "/api/admin/jobs";
    private static final String ALL = JOBS + "/executions";
    private static final String TOKENS = JOBS + "/token-cleanup/executions";
    private static final String NOTIFICATIONS = JOBS + "/admin-notification-retention/executions";
    private static final Instant START = Instant.parse("2026-03-29T00:00:00Z");

    @Autowired MockMvc mvc;
    @Autowired JobExecutionRepository history;
    @Autowired TransactionTemplate tx;
    @Autowired DSLContext dsl;

    @AfterEach
    void cleanUp() {
        dsl.deleteFrom(JOB_EXECUTIONS).execute();
    }

    private ResultActions admin(String path) throws Exception {
        return mvc.perform(get(path).with(user("admin").roles("ADMIN")));
    }

    @ParameterizedTest
    @ValueSource(strings = {JOBS, JOBS + "/retention", ALL, TOKENS, TOKENS + "/00000000-0000-0000-0000-000000000001"})
    void requiresAdminSession(String path) throws Exception {
        mvc.perform(get(path)).andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        mvc.perform(get(path).with(user("reader").roles("USER"))).andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void retentionReportsStoredRowsWithoutDeletingThem() throws Exception {
        String path = JOBS + "/retention";
        admin(path).andExpect(status().isOk())
                .andExpect(jsonPath("$.retentionDays").value(90))
                .andExpect(jsonPath("$.cron").value("0 45 3 * * *"))
                .andExpect(jsonPath("$.zone").value("Europe/Paris"))
                .andExpect(jsonPath("$.nextScheduledAt").isString())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.eligible").value(0))
                .andExpect(jsonPath("$.oldestClosedAt").value(nullValue()));
        Instant now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        Instant old = now.minusSeconds(100L * 86400);
        history.startScheduled(TOKEN_CLEANUP, old.minusSeconds(1));
        failed(old);
        failed(now);
        admin(path).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.eligible").value(1))
                .andExpect(jsonPath("$.oldestClosedAt").value(old.toString()));
        admin(ALL).andExpect(jsonPath("$.total").value(3));
    }

    @Test
    void emptyCatalogueIncludesDisabledScheduleAndManualCapability() throws Exception {
        admin(JOBS).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].jobName").value("token-cleanup"))
                .andExpect(jsonPath("$[0].schedulingEnabled").value(false))
                .andExpect(jsonPath("$[0].manualAllowed").value(true))
                .andExpect(jsonPath("$[0].nextScheduledAt").value(nullValue()))
                .andExpect(jsonPath("$[0].lastExecution").value(nullValue()))
                .andExpect(jsonPath("$[0].lastSuccessfulExecution").value(nullValue()))
                .andExpect(jsonPath("$[0].zone").value("Europe/Paris"))
                .andExpect(jsonPath("$[1].zone").value("Europe/Paris"))
                .andExpect(jsonPath("$[1].cron").value("0 15 3 * * *"))
                .andExpect(jsonPath("$[1].nextScheduledAt").isString())
                .andExpect(jsonPath("$[1].manualAllowed").value(false));
        admin(TOKENS).andExpect(status().isOk()).andExpect(jsonPath("$.results").isEmpty())
                .andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.size").value(10));
    }

    @Test
    void lastSuccessIsIndependentOfNewerRunningExecution() throws Exception {
        UUID success = history.startScheduled(TOKEN_CLEANUP, START);
        tx.executeWithoutResult(status -> history.succeed(success, START.plusSeconds(1), 1000, new TokenCounts(2, 1)));
        UUID running = history.startScheduled(TOKEN_CLEANUP, START.plusSeconds(2));
        admin(JOBS).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].lastExecution.id").value(running.toString()))
                .andExpect(jsonPath("$[0].lastExecution.status").value("RUNNING"))
                .andExpect(jsonPath("$[0].lastSuccessfulExecution.id").value(success.toString()))
                .andExpect(jsonPath("$[0].lastSuccessfulExecution.result.passwordResetTokensDeleted").value(2));
        admin(TOKENS + "/" + success).andExpect(status().isOk())
                .andExpect(jsonPath("$.result.emailVerificationTokensDeleted").value(1))
                .andExpect(jsonPath("$.partialChanges").value(false))
                .andExpect(jsonPath("$.triggeredBy").doesNotHaveJsonPath());
        admin(NOTIFICATIONS + "/" + success).andExpect(status().isNotFound());
    }

    @Test
    void showsPartialFailureAndSeparateInterruptionDetectionTime() throws Exception {
        UUID first = history.startScheduled(ADMIN_NOTIFICATION_RETENTION, START);
        UUID second = history.startScheduled(ADMIN_NOTIFICATION_RETENTION, START.plusSeconds(1));
        tx.executeWithoutResult(status -> {
            history.recordProgress(first, new NotificationCounts(500, 1, false));
            history.recordProgress(second, new NotificationCounts(1000, 2, false));
        });
        history.fail(first, START.plusSeconds(1), 1000, PURGE_FAILED);
        history.interruptPreviousBatch(START.plusSeconds(2), START.plusSeconds(10));
        admin(NOTIFICATIONS + "/" + first).andExpect(status().isOk())
                .andExpect(jsonPath("$.partialChanges").value(true))
                .andExpect(jsonPath("$.errorCode").value("PURGE_FAILED"))
                .andExpect(jsonPath("$.result.deletedCount").value(500));
        admin(NOTIFICATIONS + "/" + second).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INTERRUPTED"))
                .andExpect(jsonPath("$.partialChanges").value(true))
                .andExpect(jsonPath("$.result.batches").value(2))
                .andExpect(jsonPath("$.durationMs").value(nullValue()))
                .andExpect(jsonPath("$.finishedAt").value(nullValue()))
                .andExpect(jsonPath("$.interruptionDetectedAt").value(START.plusSeconds(10).toString()));
    }

    @Test
    void combinesFiltersAndBreaksTiesByDescendingUuid() throws Exception {
        var a = failed(START).toString();
        var b = failed(START).toString();
        failed(START.minusSeconds(1));
        failed(START.plusSeconds(1));
        history.startScheduled(TOKEN_CLEANUP, START);
        history.startScheduled(ADMIN_NOTIFICATION_RETENTION, START);
        String query = TOKENS + "?status=FAILED&triggerType=CRON&startedFrom=" + START
                + "&startedBefore=" + START.plusSeconds(1) + "&size=1&page=";
        admin(query + "0").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.results.length()").value(1))
                .andExpect(jsonPath("$.results[0].partialChanges").value(false))
                .andExpect(jsonPath("$.results[0].id").value(a.compareTo(b) > 0 ? a : b));
        admin(query + "1").andExpect(status().isOk()).andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.results[0].id").value(a.compareTo(b) < 0 ? a : b));
        admin(query + "2").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.results").isEmpty());
        admin(TOKENS + "?triggerType=MANUAL").andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void filtersAndPaginatesAcrossJobs() throws Exception {
        admin(ALL).andExpect(status().isOk()).andExpect(jsonPath("$.results").isEmpty());
        var token = failed(START);
        var notification = history.startScheduled(ADMIN_NOTIFICATION_RETENTION, START.plusSeconds(1));
        history.fail(notification, START.plusSeconds(1), 0, PURGE_FAILED);
        history.startScheduled(TOKEN_CLEANUP, START.plusSeconds(2));
        String query = ALL + "?status=FAILED&triggerType=CRON&startedFrom=" + START
                + "&startedBefore=" + START.plusSeconds(3) + "&size=1&page=";
        admin(query + "0").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.results.length()").value(1))
                .andExpect(jsonPath("$.results[0].jobName").value("admin-notification-retention"))
                .andExpect(jsonPath("$.results[0].id").value(notification.toString()))
                .andExpect(jsonPath("$.results[0].triggeredBy").doesNotHaveJsonPath());
        admin(query + "1").andExpect(jsonPath("$.results[0].id").value(token.toString()));
        admin(ALL + "?triggerType=MANUAL").andExpect(jsonPath("$.total").value(0));
        admin(ALL + "?startedBefore=" + START.plusSeconds(1)).andExpect(jsonPath("$.total").value(1));
    }

    private UUID failed(Instant start) {
        UUID id = history.startScheduled(TOKEN_CLEANUP, start);
        history.fail(id, start, 0, PURGE_FAILED);
        return id;
    }

    @ParameterizedTest
    @ValueSource(strings = {"?page=-1", "?size=0", "?size=21", "?status=BAD", "?triggerType=SCHEDULED",
            "?startedFrom=bad", "?startedBefore=bad", "/bad",
            "?startedFrom=2026-03-29T01:00:00Z&startedBefore=2026-03-29T01:00:00Z",
            "?startedFrom=2026-03-30T01:00:00Z&startedBefore=2026-03-29T01:00:00Z"})
    void invalidInputReturnsProblemDetail(String suffix) throws Exception {
        if (suffix.startsWith("?")) {
            admin(ALL + suffix).andExpect(status().isBadRequest())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
        admin(TOKENS + suffix).andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void missingResourcesReturnProblemDetail() throws Exception {
        String unknown = JOBS + "/unknown/executions";
        for (String path : new String[]{unknown, unknown + "/" + UUID.randomUUID(), TOKENS + "/" + UUID.randomUUID()}) {
            admin(path).andExpect(status().isNotFound())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
    }

    @Test
    void openApiDescribesSuccessfulResponsesAndBothResults() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/admin/jobs'].get.responses['200'].content").exists())
                .andExpect(jsonPath("$.paths['/api/admin/jobs/retention'].get.responses['200'].content").exists())
                .andExpect(jsonPath("$.paths['/api/admin/jobs/executions'].get.responses['200'].content").exists())
                .andExpect(jsonPath("$.components.schemas.JobExecutionPage").exists())
                .andExpect(jsonPath("$.components.schemas.JobExecutionView.properties.result.oneOf[0].oneOf.length()").value(2))
                .andExpect(jsonPath("$.components.schemas.JobExecutionView.properties.result.oneOf[1].type").value("null"));
    }
}
