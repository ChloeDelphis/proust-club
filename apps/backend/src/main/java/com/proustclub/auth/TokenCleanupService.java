package com.proustclub.auth;

import com.proustclub.admin.jobs.JobExecutionRepository.TokenCounts;
import com.proustclub.admin.jobs.JobExecutionTracker;
import com.proustclub.auth.repository.OneTimeTokenRepository;
import com.proustclub.auth.repository.OneTimeTokenTable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.UnexpectedRollbackException;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.ZoneOffset;
import java.util.UUID;

import static com.proustclub.admin.jobs.JobExecutionRepository.Job.TOKEN_CLEANUP;

@Service
public class TokenCleanupService {

    private static final Logger log = LoggerFactory.getLogger(TokenCleanupService.class);

    private final OneTimeTokenRepository tokenRepository;
    private final Clock clock;
    private final TransactionTemplate transaction;
    private final JobExecutionTracker tracker;

    public TokenCleanupService(
            OneTimeTokenRepository tokenRepository, Clock clock, JobExecutionTracker tracker,
            PlatformTransactionManager transactionManager
    ) {
        this.tokenRepository = tokenRepository;
        this.clock = clock;
        this.tracker = tracker;
        this.transaction = new TransactionTemplate(transactionManager);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transaction.setTimeout(30);
    }

    public TokenCleanupResult cleanupScheduled() {
        return tracker.scheduled(TOKEN_CLEANUP, run -> cleanup(run, TokenCleanupResult.Trigger.SCHEDULED));
    }

    public TokenCleanupResult cleanupManually(UUID actor) {
        return tracker.manual(TOKEN_CLEANUP, actor, run -> cleanup(run, TokenCleanupResult.Trigger.MANUAL));
    }

    private TokenCleanupResult cleanup(JobExecutionTracker.Run run, TokenCleanupResult.Trigger trigger) {
        var cutoff = run.startedAt().atOffset(ZoneOffset.UTC);
        var counts = transaction.execute(status -> {
            int reset = tokenRepository.deleteUnusable(OneTimeTokenTable.PASSWORD_RESET, cutoff);
            int verification = tokenRepository.deleteUnusable(OneTimeTokenTable.EMAIL_VERIFICATION, cutoff);
            if (status.isRollbackOnly()) {
                throw new UnexpectedRollbackException("Token cleanup transaction was marked for rollback.");
            }
            var deleted = new TokenCounts(reset, verification);
            run.succeed(deleted);
            return deleted;
        });
        var result = new TokenCleanupResult(trigger, TokenCleanupResult.Status.SUCCESS, run.startedAt(), clock.instant(),
                run.elapsedMillis(), counts.passwordResetTokensDeleted(), counts.emailVerificationTokensDeleted(),
                (long) counts.passwordResetTokensDeleted() + counts.emailVerificationTokensDeleted());
        log.info("Token cleanup committed (passwordResetDeleted={}, emailVerificationDeleted={})",
                result.passwordResetTokensDeleted(), result.emailVerificationTokensDeleted());
        return result;
    }
}
