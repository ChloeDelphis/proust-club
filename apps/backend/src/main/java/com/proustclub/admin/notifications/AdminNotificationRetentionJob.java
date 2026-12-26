package com.proustclub.admin.notifications;

import com.proustclub.admin.AdminDataRepository;
import com.proustclub.admin.jobs.JobExecutionRepository.NotificationCounts;
import com.proustclub.admin.jobs.JobExecutionTracker;
import com.proustclub.admin.jobs.JobSchedules;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import static com.proustclub.admin.jobs.JobExecutionRepository.Job.ADMIN_NOTIFICATION_RETENTION;

@Component
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class AdminNotificationRetentionJob {

    private static final Logger log = LoggerFactory.getLogger(AdminNotificationRetentionJob.class);
    private static final int BATCH_SIZE = 500;
    private static final int MAX_BATCHES_PER_RUN = 20;

    private final AdminDataRepository repository;
    private final int retentionDays;
    private final JobExecutionTracker tracker;
    private final TransactionTemplate batch;

    public AdminNotificationRetentionJob(
            AdminDataRepository repository, JobExecutionTracker tracker, PlatformTransactionManager transactions,
            @Value("${app.admin.notifications.retention-days:30}") int retentionDays) {
        if (retentionDays < 1) throw new IllegalArgumentException("Admin notification retention must be positive.");
        this.repository = repository;
        this.tracker = tracker;
        this.batch = new TransactionTemplate(transactions);
        this.retentionDays = retentionDays;
    }

    @Scheduled(cron = JobSchedules.NOTIFICATION_CRON, zone = JobSchedules.NOTIFICATION_ZONE)
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void purgeExpiredNotifications() {
        var result = tracker.scheduled(ADMIN_NOTIFICATION_RETENTION, this::purge);
        log.info("Admin notification retention purge completed (deletedCount={}, batches={}, batchLimitReached={})",
                result.deletedCount(), result.batches(), result.batchLimitReached());
    }

    private NotificationCounts purge(JobExecutionTracker.Run run) {
        var cutoff = run.startedAt().atOffset(ZoneOffset.UTC).minusDays(retentionDays);
        var result = new Batch(new NotificationCounts(0, 0, false), false);
        while (!result.finished()) {
            var previous = result.counts();
            result = batch.execute(status -> purgeBatch(run, cutoff, previous));
        }
        return result.counts();
    }

    private record Batch(NotificationCounts counts, boolean finished) {}

    private Batch purgeBatch(JobExecutionTracker.Run run, OffsetDateTime cutoff, NotificationCounts previous) {
        int deleted = repository.purgeCompletedNotificationsBefore(cutoff, BATCH_SIZE);
        int batches = previous.batches() + 1;
        boolean limitReached = batches == MAX_BATCHES_PER_RUN && deleted == BATCH_SIZE;
        var counts = new NotificationCounts(previous.deletedCount() + deleted, batches, limitReached);
        boolean finished = deleted < BATCH_SIZE || limitReached;
        if (finished) {
            run.succeed(counts);
        } else {
            run.progress(counts);
        }
        return new Batch(counts, finished);
    }
}
