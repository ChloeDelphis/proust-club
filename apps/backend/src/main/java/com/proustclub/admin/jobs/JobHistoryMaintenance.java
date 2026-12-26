package com.proustclub.admin.jobs;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

@Component
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class JobHistoryMaintenance {

    private static final Logger log = LoggerFactory.getLogger(JobHistoryMaintenance.class);
    private final JobExecutionRepository history;
    private final Clock clock;
    private final Instant startup;

    public JobHistoryMaintenance(JobExecutionRepository history, Clock clock) {
        this.history = history;
        this.clock = clock;
        this.startup = clock.instant();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onReady() {
        // Keep the database wait off both the startup thread and the notification scheduler.
        var task = new FutureTask<Void>(() -> {
            reconcile();
            return null;
        });
        CompletableFuture.delayedExecutor(5, TimeUnit.SECONDS).execute(() -> {
            if (task.cancel(true)) log.warn("Job reconciliation exceeded its startup time budget");
        });
        Thread.startVirtualThread(task);
    }

    void reconcile() {
        try {
            int interrupted = history.interruptPreviousBatch(startup, clock.instant());
            log.info("Job history reconciliation completed (interrupted={})", interrupted);
        } catch (RuntimeException e) {
            log.warn("Job reconciliation unavailable (exceptionType={})", e.getClass().getSimpleName());
        }
    }

    @Scheduled(cron = JobSchedules.HISTORY_CRON, zone = JobSchedules.HISTORY_ZONE)
    public void purgeHistory() {
        try {
            int deleted = history.deleteExpiredBatch(clock.instant());
            log.info("Job history retention completed (deletedCount={})", deleted);
        } catch (RuntimeException e) {
            log.error("Job history retention failed (exceptionType={})", e.getClass().getSimpleName());
        }
    }
}
