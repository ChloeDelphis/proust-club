package com.proustclub.admin.jobs;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static com.proustclub.admin.jobs.JobExecutionRepository.Job.ADMIN_NOTIFICATION_RETENTION;
import static com.proustclub.admin.jobs.JobExecutionRepository.Job.TOKEN_CLEANUP;
import static org.assertj.core.api.Assertions.assertThat;

class JobSchedulesTest {
    @Test
    void notificationRetentionStaysAt0315ParisTimeAcrossClockChanges() {
        var schedule = new JobSchedules(true, "0 0 0 * * *", "Europe/Paris").forJob(ADMIN_NOTIFICATION_RETENTION);
        assertThat(schedule.nextAfter(Instant.parse("2026-03-29T00:00:00Z")))
                .isEqualTo(Instant.parse("2026-03-29T01:15:00Z"));
        assertThat(schedule.nextAfter(Instant.parse("2026-10-25T00:00:00Z")))
                .isEqualTo(Instant.parse("2026-10-25T02:15:00Z"));
    }

    @Test
    void skipsMissingLocalTimeAndHandlesBothOccurrencesInAutumn() {
        var schedule = new JobSchedules(true, "0 30 2 * * *", "Europe/Paris").forJob(TOKEN_CLEANUP);
        assertThat(schedule.nextAfter(Instant.parse("2026-03-29T00:00:00Z")))
                .isEqualTo(Instant.parse("2026-03-30T00:30:00Z"));
        assertThat(schedule.nextAfter(Instant.parse("2026-10-25T00:00:00Z")))
                .isEqualTo(Instant.parse("2026-10-25T00:30:00Z"));
        assertThat(schedule.nextAfter(Instant.parse("2026-10-25T00:30:00Z")))
                .isEqualTo(Instant.parse("2026-10-25T01:30:00Z"));
    }

    @Test
    void disabledCronHasNoNextOccurrence() {
        var schedule = new JobSchedules(true, "-", "Europe/Paris").forJob(TOKEN_CLEANUP);
        assertThat(schedule.enabled()).isFalse();
        assertThat(schedule.nextAfter(Instant.EPOCH)).isNull();
    }
}
