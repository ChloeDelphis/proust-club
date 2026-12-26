package com.proustclub.auth;

import com.proustclub.admin.jobs.JobHistoryMaintenance;
import com.proustclub.admin.notifications.AdminNotificationRetentionJob;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.Trigger;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.support.SimpleTriggerContext;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(OutputCaptureExtension.class)
@Timeout(10)
class TokenCleanupSchedulerTest {

    private static final String PROPERTY_PREFIX = "app.auth.token-cleanup.";
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-07-14T20:00:00Z"), ZoneOffset.UTC);

    private final TokenCleanupService service = mock(TokenCleanupService.class);
    private final TaskScheduler taskScheduler = mock(TaskScheduler.class);
    private final WebApplicationContextRunner webContext = new WebApplicationContextRunner()
            .withUserConfiguration(SchedulingConfiguration.class, TokenCleanupScheduler.class)
            .withBean(TokenCleanupService.class, () -> service)
            .withBean(TaskScheduler.class, () -> taskScheduler);

    @Test
    void registersMidnightParisCronByDefaultAndInvokesServiceThroughTheScheduledTask() {
        webContext.run(context -> {
            assertThat(context).hasSingleBean(TokenCleanupScheduler.class);
            var trigger = ArgumentCaptor.forClass(Trigger.class);
            Runnable task = captureScheduledTask(trigger);

            assertThat(trigger.getValue().nextExecution(new SimpleTriggerContext(CLOCK)))
                    .isEqualTo(Instant.parse("2026-07-14T22:00:00Z"));
            verifyNoInteractions(service);

            task.run();

            verify(service).cleanupScheduled();
        });
    }

    @Test
    void usesConfiguredCronAndZone() {
        webContext.withPropertyValues(
                PROPERTY_PREFIX + "cron=0 15 3 * * *",
                PROPERTY_PREFIX + "zone=America/Montreal"
        ).run(context -> {
            verifyNoInteractions(service);

            var trigger = ArgumentCaptor.forClass(Trigger.class);
            Runnable task = captureScheduledTask(trigger);
            assertThat(trigger.getValue().nextExecution(new SimpleTriggerContext(CLOCK)))
                    .isEqualTo(Instant.parse("2026-07-15T07:15:00Z"));

            task.run();

            verify(service).cleanupScheduled();
        });
    }

    @Test
    void doesNotScheduleCleanupWhenDisabled() {
        webContext.withPropertyValues(PROPERTY_PREFIX + "enabled=false")
                .run(context -> {
                    assertThat(context).doesNotHaveBean(TokenCleanupScheduler.class);

                    verifyNoInteractions(service, taskScheduler);
                });
    }

    @ParameterizedTest
    @ValueSource(strings = {"import", "admin-provision", "admin-mfa-reset"})
    void doesNotScheduleAnyPurgeInANonWebCliContext(String profile) {
        new ApplicationContextRunner()
                .withUserConfiguration(SchedulingConfiguration.class, TokenCleanupScheduler.class,
                        AdminNotificationRetentionJob.class, JobHistoryMaintenance.class)
                .withPropertyValues("spring.profiles.active=" + profile, PROPERTY_PREFIX + "enabled=true")
                .withBean(TokenCleanupService.class, () -> service)
                .withBean(TaskScheduler.class, () -> taskScheduler)
                .run(context -> {
                    assertThat(context).doesNotHaveBean(TokenCleanupScheduler.class);
                    assertThat(context).doesNotHaveBean(AdminNotificationRetentionJob.class);
                    assertThat(context).doesNotHaveBean(JobHistoryMaintenance.class);

                    verifyNoInteractions(service, taskScheduler);
                });
    }

    @Test
    void logsScheduledCleanupFailureWithoutPropagatingIt(CapturedOutput output) {
        doThrow(new IllegalStateException("Internal service details")).when(service).cleanupScheduled();

        webContext.run(context -> {
            captureScheduledTask(ArgumentCaptor.forClass(Trigger.class)).run();

            verify(service).cleanupScheduled();
            assertThat(output.getAll())
                    .contains("Scheduled token cleanup failed (exceptionType=IllegalStateException)")
                    .doesNotContain("Internal service details");
        });
    }

    private Runnable captureScheduledTask(ArgumentCaptor<Trigger> trigger) {
        var task = ArgumentCaptor.forClass(Runnable.class);
        verify(taskScheduler).schedule(task.capture(), trigger.capture());
        return task.getValue();
    }

    @TestConfiguration(proxyBeanMethods = false)
    @EnableScheduling
    static class SchedulingConfiguration {
    }
}
