package com.proustclub.auth;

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
import java.util.concurrent.TimeUnit;

@Service
public class TokenCleanupService {

    private static final Logger log = LoggerFactory.getLogger(TokenCleanupService.class);

    private final OneTimeTokenRepository tokenRepository;
    private final Clock clock;
    private final TransactionTemplate transaction;

    public TokenCleanupService(
            OneTimeTokenRepository tokenRepository, Clock clock, PlatformTransactionManager transactionManager
    ) {
        this.tokenRepository = tokenRepository;
        this.clock = clock;
        this.transaction = new TransactionTemplate(transactionManager);
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transaction.setTimeout(30);
    }

    public TokenCleanupResult cleanupUnusableTokens(TokenCleanupResult.Trigger trigger) {
        long startedNanos = System.nanoTime();
        var startedAt = clock.instant();
        var cutoff = startedAt.atOffset(ZoneOffset.UTC);
        var counts = transaction.execute(status -> {
            int reset = tokenRepository.deleteUnusable(OneTimeTokenTable.PASSWORD_RESET, cutoff);
            int verification = tokenRepository.deleteUnusable(OneTimeTokenTable.EMAIL_VERIFICATION, cutoff);
            if (status.isRollbackOnly()) {
                throw new UnexpectedRollbackException("Token cleanup transaction was marked for rollback.");
            }
            return new DeletionCounts(reset, verification);
        });
        long durationMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startedNanos);
        var result = new TokenCleanupResult(trigger, TokenCleanupResult.Status.SUCCESS, startedAt, clock.instant(),
                durationMs, counts.reset(), counts.verification(), (long) counts.reset() + counts.verification());
        log.info("Token cleanup committed (passwordResetDeleted={}, emailVerificationDeleted={})",
                result.passwordResetTokensDeleted(), result.emailVerificationTokensDeleted());
        return result;
    }

    private record DeletionCounts(int reset, int verification) {}
}
