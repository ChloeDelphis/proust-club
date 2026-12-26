package com.proustclub.admin.jobs;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.*;

class JobHistoryMaintenanceTest {

    private static final Instant NOW = Instant.parse("2026-12-20T01:00:00Z");
    private final JobExecutionRepository history = mock(JobExecutionRepository.class);
    private final JobHistoryMaintenance maintenance = new JobHistoryMaintenance(history, Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void purgesHistoryAt0345ParisTimeAcrossClockChanges() throws NoSuchMethodException {
        var schedule = JobHistoryMaintenance.class.getMethod("purgeHistory").getAnnotation(Scheduled.class);
        var zone = ZoneId.of(schedule.zone());
        var cron = CronExpression.parse(schedule.cron());
        assertThat(cron.next(Instant.parse("2026-03-29T00:00:00Z").atZone(zone)))
                .isEqualTo(Instant.parse("2026-03-29T01:45:00Z").atZone(zone));
        assertThat(cron.next(Instant.parse("2026-10-25T00:00:00Z").atZone(zone)))
                .isEqualTo(Instant.parse("2026-10-25T02:45:00Z").atZone(zone));
    }

    @Test
    @Timeout(10)
    void startupReturnsWhileReconciliationIsBlockedAndCancelsItAtTheDeadline() throws Exception {
        var started = new CountDownLatch(1);
        var interrupted = new CountDownLatch(1);
        when(history.interruptPreviousBatch(NOW, NOW)).thenAnswer(invocation -> {
            started.countDown();
            try {
                new CountDownLatch(1).await();
            } catch (InterruptedException e) {
                interrupted.countDown();
                Thread.currentThread().interrupt();
            }
            return 0;
        });

        maintenance.onReady();

        assertThat(started.await(2, TimeUnit.SECONDS)).isTrue();
        assertThat(interrupted.getCount()).isOne();
        assertThat(interrupted.await(7, TimeUnit.SECONDS)).isTrue();
        verify(history).interruptPreviousBatch(NOW, NOW);
        verifyNoMoreInteractions(history);
    }

    @Test
    void maintenanceFailuresAreContained() {
        when(history.interruptPreviousBatch(NOW, NOW)).thenThrow(new IllegalStateException());
        when(history.deleteExpiredBatch(NOW)).thenThrow(new IllegalStateException());
        assertThatCode(maintenance::reconcile).doesNotThrowAnyException();
        assertThatCode(maintenance::purgeHistory).doesNotThrowAnyException();
    }
}
