package com.proustclub.admin.maintenance;

import com.proustclub.auth.TokenCleanupResult;
import com.proustclub.auth.TokenCleanupService;
import com.proustclub.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class AdminMaintenanceController {

    private static final Logger log = LoggerFactory.getLogger(AdminMaintenanceController.class);

    private final TokenCleanupService cleanupService;
    private final CurrentUser currentUser;

    public AdminMaintenanceController(TokenCleanupService cleanupService, CurrentUser currentUser) {
        this.cleanupService = cleanupService;
        this.currentUser = currentUser;
    }

    @PostMapping(value = "/api/admin/maintenance/token-cleanup", produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Run token cleanup", description = "Requires an admin session and a valid CSRF token. "
            + "Deletes expired or consumed tokens and returns the committed counts. "
            + "The response duration includes commit. Stored execution timing ends before the history write.")
    @ApiResponse(responseCode = "200", description = "Committed cleanup result")
    @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "403", description = "Admin role or valid CSRF token required", content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = ProblemDetail.class)))
    @ApiResponse(responseCode = "500", description = "Cleanup failed", content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE, schema = @Schema(implementation = ProblemDetail.class)))
    public TokenCleanupResult cleanupTokens(Authentication authentication) {
        var adminId = currentUser.resolveUuid(authentication);
        try {
            var result = cleanupService.cleanupManually(adminId);
            log.info("admin_token_cleanup outcome=success actorUserId={}", adminId);
            return result;
        } catch (RuntimeException e) {
            log.error("admin_token_cleanup outcome=failure actorUserId={} exceptionType={}",
                    adminId, e.getClass().getSimpleName());
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Token cleanup failed.");
        }
    }
}
