package com.proustclub.admin.maintenance;

import com.proustclub.TestcontainersConfiguration;
import com.proustclub.admin.auth.AdminMfaService;
import com.proustclub.auth.TokenCleanupScheduler;
import com.proustclub.auth.repository.OneTimeTokenRepository;
import com.proustclub.auth.repository.OneTimeTokenTable;
import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static com.proustclub.auth.repository.OneTimeTokenTable.EMAIL_VERIFICATION;
import static com.proustclub.auth.repository.OneTimeTokenTable.PASSWORD_RESET;
import static com.proustclub.jooq.admin.Tables.ADMIN_MFA_CREDENTIALS;
import static com.proustclub.jooq.admin.Tables.ADMIN_MFA_RECOVERY_CODES;
import static com.proustclub.jooq.identity.Tables.USERS;
import static com.proustclub.jooq.maintenance.Tables.JOB_EXECUTIONS;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "app.auth.token-cleanup.enabled=false",
        "spring.mvc.problemdetails.enabled=true",
        "app.admin.mfa-encryption-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
})
@Import(TestcontainersConfiguration.class)
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class AdminMaintenanceIntegrationTest {

    private static final String ENDPOINT = "/api/admin/maintenance/token-cleanup";
    private static final String PASSWORD = "local-admin-test-password";
    private static final OffsetDateTime NOW = OffsetDateTime.parse("2026-12-20T19:30:00Z");

    @Autowired MockMvc mockMvc;
    @Autowired DSLContext dsl;
    @Autowired ApplicationContext context;
    @Autowired AdminMfaService mfaService;
    @Autowired PasswordEncoder passwordEncoder;
    @Autowired PlatformTransactionManager transactionManager;
    @MockitoSpyBean OneTimeTokenRepository tokenRepository;
    @TestBean Clock clock;

    private final List<UUID> fixtureUsers = new ArrayList<>();

    static Clock clock() {
        return Clock.fixed(NOW.toInstant(), ZoneOffset.UTC);
    }

    @AfterEach
    void removeFixtures() {
        dsl.deleteFrom(JOB_EXECUTIONS).execute();
        dsl.deleteFrom(USERS).where(USERS.UUID.in(fixtureUsers)).execute();
    }

    @Test
    void adminWithMfaCanCleanUpAndReadCommittedCountsEvenWithSchedulingDisabled(CapturedOutput output)
            throws Exception {
        var admin = createAdmin();
        var session = signIn(admin);
        insertToken(PASSWORD_RESET, NOW, null);
        insertToken(PASSWORD_RESET, NOW.plusMinutes(5), NOW.minusMinutes(1));
        insertToken(EMAIL_VERIFICATION, NOW.minusMinutes(1), null);
        long valid = insertToken(EMAIL_VERIFICATION, NOW.plusMinutes(5), null);

        assertThat(context.getBeansOfType(TokenCleanupScheduler.class)).isEmpty();
        // Client-supplied values cannot change the server's cleanup criteria.
        var response = mockMvc.perform(post(ENDPOINT).session(session).with(csrf())
                        .queryParam("cutoff", NOW.plusYears(1).toString()))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(response.getContentType()).startsWith("application/json");
        var result = new ObjectMapper().readTree(response.getContentAsString());
        assertThat(result.size()).isEqualTo(8);
        var execution = dsl.selectFrom(JOB_EXECUTIONS).fetchSingle();
        assertThat(execution.getTriggeredBy()).isEqualTo(admin.id());
        assertThat(execution.getTriggerType()).isEqualTo("MANUAL");
        assertThat(execution.getStatus()).isEqualTo("SUCCESS");
        mockMvc.perform(get("/api/admin/jobs").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].lastExecution.id").value(execution.getId().toString()))
                .andExpect(jsonPath("$[0].lastSuccessfulExecution.id").value(execution.getId().toString()));
        String path = "/api/admin/jobs/token-cleanup/executions";
        mockMvc.perform(get(path).session(session).param("triggerType", "MANUAL"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        var detail = mockMvc.perform(get(path + "/" + execution.getId()).session(session))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(detail).doesNotContain(admin.id().toString(), admin.email(), "triggeredBy");
        assertThat(result.get("trigger").asText()).isEqualTo("MANUAL");
        assertThat(result.get("status").asText()).isEqualTo("SUCCESS");
        assertThat(result.get("startedAt").asText()).isEqualTo(NOW.toInstant().toString());
        assertThat(result.get("finishedAt").asText()).isEqualTo(NOW.toInstant().toString());
        assertThat(result.get("durationMs").isIntegralNumber()).isTrue();
        assertThat(result.get("durationMs").asLong()).isNotNegative();
        assertThat(result.get("passwordResetTokensDeleted").asInt()).isEqualTo(2);
        assertThat(result.get("emailVerificationTokensDeleted").asInt()).isEqualTo(1);
        assertThat(result.get("totalDeleted").asLong()).isEqualTo(3);
        assertThat(tokenIds(PASSWORD_RESET)).isEmpty();
        assertThat(tokenIds(EMAIL_VERIFICATION)).containsExactly(valid);
        assertThat(output.getAll()).contains("admin_token_cleanup outcome=success actorUserId=" + admin.id())
                .doesNotContain(admin.email(), admin.recoveryCode());
    }

    @Test
    void returnsZeroCountsWhenThereIsNothingToClean() throws Exception {
        mockMvc.perform(post(ENDPOINT).session(signIn(createAdmin())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passwordResetTokensDeleted").value(0))
                .andExpect(jsonPath("$.emailVerificationTokensDeleted").value(0))
                .andExpect(jsonPath("$.totalDeleted").value(0));
    }

    @Test
    void refusesAnonymousAndNonAdminRequests() throws Exception {
        mockMvc.perform(post(ENDPOINT).with(csrf())).andExpect(status().isUnauthorized());
        mockMvc.perform(post(ENDPOINT).with(user("reader@example.test").roles("USER")).with(csrf()))
                .andExpect(status().isForbidden());
    }

    @Test
    void refusesPasswordOnlyAndInvalidMfa() throws Exception {
        var admin = createAdmin();
        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"%s"}
                                """.formatted(admin.email(), PASSWORD)))
                .andExpect(status().isUnauthorized());
        var login = adminLogin(admin, "NOT-A-RECOVERY-CODE").andExpect(status().isUnauthorized()).andReturn();
        var request = post(ENDPOINT).with(csrf());
        if (login.getRequest().getSession(false) instanceof MockHttpSession session) {
            request.session(session);
        }
        mockMvc.perform(request).andExpect(status().isUnauthorized());
    }

    @Test
    void requiresCsrfEvenWithAnAuthenticatedAdminSession() throws Exception {
        var session = signIn(createAdmin());
        mockMvc.perform(post(ENDPOINT).session(session)).andExpect(status().isForbidden());
        mockMvc.perform(post(ENDPOINT).session(session).with(csrf().useInvalidToken()))
                .andExpect(status().isForbidden());
    }

    @Test
    void returnsSafeProblemDetailAndRollsBackOnDatabaseLockTimeout(CapturedOutput output) throws Exception {
        var admin = createAdmin();
        var session = signIn(admin);
        long reset = insertToken(PASSWORD_RESET, NOW, null);
        long verification = insertToken(EMAIL_VERIFICATION, NOW, null);
        doAnswer(invocation -> {
            dsl.select(DSL.function(DSL.name("set_config"), String.class,
                    DSL.val("lock_timeout"), DSL.val("50ms"), DSL.val(true))).fetchSingle();
            return invocation.callRealMethod();
        }).when(tokenRepository).deleteUnusable(EMAIL_VERIFICATION, NOW);

        // Hold the second row in another transaction while the endpoint runs its own transaction.
        new TransactionTemplate(transactionManager).executeWithoutResult(outer -> {
            dsl.select(EMAIL_VERIFICATION.id).from(EMAIL_VERIFICATION.table)
                    .where(EMAIL_VERIFICATION.id.eq(verification)).forUpdate().fetchSingle();
            try {
                mockMvc.perform(post(ENDPOINT).session(session).with(csrf()))
                        .andExpect(status().isInternalServerError())
                        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                        .andExpect(jsonPath("$.detail").value("Token cleanup failed."));
            } catch (Exception e) {
                throw new AssertionError(e);
            }
        });

        assertThat(tokenIds(PASSWORD_RESET)).containsExactly(reset);
        assertThat(tokenIds(EMAIL_VERIFICATION)).containsExactly(verification);
        assertThat(output.getAll()).contains("admin_token_cleanup outcome=failure actorUserId=" + admin.id())
                .doesNotContain("Token cleanup committed");
    }

    private MockHttpSession signIn(AdminFixture admin) throws Exception {
        return (MockHttpSession) adminLogin(admin, admin.recoveryCode()).andExpect(status().isOk())
                .andReturn().getRequest().getSession(false);
    }

    private ResultActions adminLogin(AdminFixture admin, String code) throws Exception {
        return mockMvc.perform(post("/api/admin/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s","code":"%s"}
                        """.formatted(admin.email(), PASSWORD, code)));
    }

    private AdminFixture createAdmin() {
        UUID id = UUID.randomUUID();
        String email = id + "@example.test";
        String code = mfaService.recoveryCode();
        insertUser(id, email, "ADMIN");
        dsl.insertInto(ADMIN_MFA_CREDENTIALS).set(ADMIN_MFA_CREDENTIALS.USER_ID, id)
                .set(ADMIN_MFA_CREDENTIALS.SECRET_CIPHERTEXT, mfaService.encrypt(mfaService.generateSecret())).execute();
        dsl.insertInto(ADMIN_MFA_RECOVERY_CODES).set(ADMIN_MFA_RECOVERY_CODES.USER_ID, id)
                .set(ADMIN_MFA_RECOVERY_CODES.CODE_HASH, mfaService.recoveryCodeHash(code)).execute();
        return new AdminFixture(id, email, code);
    }

    private long insertToken(OneTimeTokenTable table, OffsetDateTime expiresAt, OffsetDateTime usedAt) {
        UUID id = UUID.randomUUID();
        insertUser(id, id + "@example.test", "USER");
        return dsl.insertInto(table.table).set(table.userId, id).set(table.tokenHash, UUID.randomUUID().toString())
                .set(table.expiresAt, expiresAt).set(table.usedAt, usedAt)
                .returningResult(table.id).fetchSingle().value1();
    }

    private void insertUser(UUID id, String email, String role) {
        dsl.insertInto(USERS).set(USERS.UUID, id).set(USERS.EMAIL, email).set(USERS.ROLE, role)
                .set(USERS.PASSWORD_HASH, passwordEncoder.encode(PASSWORD)).set(USERS.EMAIL_VERIFIED, true).execute();
        fixtureUsers.add(id);
    }

    private List<Long> tokenIds(OneTimeTokenTable table) {
        return dsl.select(table.id).from(table.table).fetch(table.id);
    }

    private record AdminFixture(UUID id, String email, String recoveryCode) {}
}
