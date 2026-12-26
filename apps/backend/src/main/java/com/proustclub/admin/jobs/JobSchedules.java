package com.proustclub.admin.jobs;

import com.proustclub.admin.jobs.JobExecutionRepository.Job;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.ZoneId;

@Component
public class JobSchedules {
    public static final String TOKEN_CRON = "${app.auth.token-cleanup.cron:0 0 0 * * *}";
    public static final String TOKEN_ZONE = "${app.auth.token-cleanup.zone:Europe/Paris}";
    public static final String NOTIFICATION_CRON = "0 15 3 * * *";
    public static final String NOTIFICATION_ZONE = "Europe/Paris";
    static final String HISTORY_CRON = "0 45 3 * * *";
    static final String HISTORY_ZONE = "Europe/Paris";
    static final Schedule HISTORY = new Schedule(true, HISTORY_CRON, HISTORY_ZONE);

    private final Schedule tokens;
    private final Schedule notifications = new Schedule(true, NOTIFICATION_CRON, NOTIFICATION_ZONE);

    public JobSchedules(@Value("${app.auth.token-cleanup.enabled:true}") boolean enabled,
                        @Value(TOKEN_CRON) String cron, @Value(TOKEN_ZONE) String zone) {
        tokens = new Schedule(enabled && !Scheduled.CRON_DISABLED.equals(cron), cron, zone);
    }

    Schedule forJob(Job job) {
        return switch (job) {
            case TOKEN_CLEANUP -> tokens;
            case ADMIN_NOTIFICATION_RETENTION -> notifications;
        };
    }

    record Schedule(boolean enabled, String cron, String zone) {
        Instant nextAfter(Instant now) {
            if (!enabled) return null;
            var next = CronExpression.parse(cron).next(now.atZone(ZoneId.of(zone)));
            return next == null ? null : next.toInstant();
        }
    }
}
