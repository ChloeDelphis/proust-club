package com.proustclub.auth;

import java.time.Instant;

public record TokenCleanupResult(
        Trigger trigger,
        Status status,
        Instant startedAt,
        Instant finishedAt,
        long durationMs,
        int passwordResetTokensDeleted,
        int emailVerificationTokensDeleted,
        long totalDeleted
) {
    public enum Trigger { MANUAL, SCHEDULED }

    public enum Status { SUCCESS }
}
