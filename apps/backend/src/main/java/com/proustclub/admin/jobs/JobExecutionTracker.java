package com.proustclub.admin.jobs;

import com.proustclub.admin.jobs.JobExecutionRepository.Failure;
import com.proustclub.admin.jobs.JobExecutionRepository.Job;
import com.proustclub.admin.jobs.JobExecutionRepository.NotificationCounts;
import com.proustclub.admin.jobs.JobExecutionRepository.Result;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;

@Service
public class JobExecutionTracker {

    private static final Logger log = LoggerFactory.getLogger(JobExecutionTracker.class);
    private final JobExecutionRepository history;
    private final Clock clock;

    public JobExecutionTracker(JobExecutionRepository history, Clock clock) {
        this.history = history;
        this.clock = clock;
    }

    public <T> T scheduled(Job job, Function<Run, T> work) {
        Instant start = clock.instant();
        long nanos = System.nanoTime();
        return new Run(history.startScheduled(job, start), start, nanos).execute(work);
    }

    public <T> T manual(Job job, UUID actor, Function<Run, T> work) {
        Instant start = clock.instant();
        long nanos = System.nanoTime();
        return new Run(history.startManual(job, actor, start), start, nanos).execute(work);
    }

    public final class Run {
        private final UUID id;
        private final Instant startedAt;
        private final long startedNanos;
        private Failure failure = Failure.PURGE_FAILED;

        private Run(UUID id, Instant startedAt, long startedNanos) {
            this.id = id;
            this.startedAt = startedAt;
            this.startedNanos = startedNanos;
        }

        public Instant startedAt() {
            return startedAt;
        }

        public long elapsedMillis() {
            return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startedNanos);
        }

        public void progress(NotificationCounts counts) {
            failure = Failure.HISTORY_WRITE_FAILED;
            history.recordProgress(id, counts);
            failure = Failure.PURGE_FAILED;
        }

        public void succeed(Result counts) {
            failure = Failure.HISTORY_WRITE_FAILED;
            history.succeed(id, clock.instant(), elapsedMillis(), counts);
            failure = Failure.PURGE_FAILED;
        }

        private <T> T execute(Function<Run, T> work) {
            try {
                return work.apply(this);
            } catch (RuntimeException original) {
                try {
                    history.fail(id, clock.instant(), elapsedMillis(), failure);
                } catch (RuntimeException trackingError) {
                    log.error("Job failure recording unavailable (executionId={}, exceptionType={})",
                            id, trackingError.getClass().getSimpleName());
                }
                throw original;
            }
        }
    }
}
