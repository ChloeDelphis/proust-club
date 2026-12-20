package com.proustclub.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@ConditionalOnProperty(prefix = "app.auth.token-cleanup", name = "enabled", havingValue = "true", matchIfMissing = true)
public class TokenCleanupScheduler {

    private static final Logger log = LoggerFactory.getLogger(TokenCleanupScheduler.class);

    private final TokenCleanupService cleanupService;

    public TokenCleanupScheduler(TokenCleanupService cleanupService) {
        this.cleanupService = cleanupService;
    }

    @Scheduled(cron = "${app.auth.token-cleanup.cron:0 0 0 * * *}",
            zone = "${app.auth.token-cleanup.zone:Europe/Paris}")
    public void runScheduledCleanup() {
        try {
            cleanupService.cleanupUnusableTokens(TokenCleanupResult.Trigger.SCHEDULED);
        } catch (RuntimeException e) {
            log.error("Scheduled token cleanup failed (exceptionType={})", e.getClass().getSimpleName());
        }
    }
}
