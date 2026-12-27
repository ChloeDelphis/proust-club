package com.proustclub.auth;


import com.proustclub.auth.repository.UserRepository;
import com.proustclub.auth.PasswordBreachChecker;
import com.proustclub.common.security.SessionPersister;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.proustclub.TestcontainersConfiguration;
import com.proustclub.auth.dto.LoginRequest;
import com.proustclub.auth.dto.RegisterRequest;
import com.proustclub.mail.MailService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class AuthControllerTest {

    @Autowired
    MockMvc mockMvc;

    @Autowired
    DSLContext dsl;

    @MockitoBean
    MailService mailService;

    // Replaces the real PasswordBreachChecker bean so no test in this class ever makes a real
    // network call. Stubbed "not compromised" by default so every existing register test keeps
    // working unchanged — individual tests below override this stub.
    @MockitoBean
    PasswordBreachChecker passwordBreachChecker;

    // Spies the real bean rather than mocking it — the point of the structural anti-enumeration
    // test below is to observe how many times the real query path is actually hit, not to stub it.
    @MockitoSpyBean
    UserRepository userRepository;

    @MockitoSpyBean
    SessionPersister sessionPersister;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void stubPasswordAsNotCompromisedByDefault() {
        when(passwordBreachChecker.isCompromised(anyString())).thenReturn(false);
    }

    @AfterEach
    void tearDown() {
        dsl.deleteFrom(DSL.table(DSL.name("identity", "users"))).execute();
    }

    @Test
    void registerCreatesAccountAndOpensSession() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.email").value("marcel@example.com"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.uuid").exists())
                .andExpect(jsonPath("$.emailVerified").value(false))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    void ordinaryUserSessionCannotAccessAdminApi() throws Exception {
        var result = mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("standard", "standard-admin-test@example.com", "hunter2222password")))
                .andExpect(status().isCreated()).andReturn();

        mockMvc.perform(get("/api/admin/dashboard").session((MockHttpSession) result.getRequest().getSession(false)))
                .andExpect(status().isForbidden());
    }

    @Test
    void registerSendsEmailConfirmation() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("emailconfirm", "emailconfirm@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        verify(mailService).sendEmailConfirmation(eq("emailconfirm@example.com"), anyString());
    }

    @Test
    void registerDuplicateEmailReturnsConflict() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("other", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isConflict());
    }

    @Test
    void registerDuplicateEmailIsCaseInsensitive() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("other", "Marcel@Example.com", "hunter2222password")))
                .andExpect(status().isConflict());
    }

    @Test
    void concurrentRegistrationsWithTheSameEmailReturnOneCreatedAndOneConflict() throws Exception {
        var bothAtInsert = new CountDownLatch(2);
        var continueInsert = new CountDownLatch(1);
        doAnswer(invocation -> {
            bothAtInsert.countDown();
            if (!bothAtInsert.await(10, TimeUnit.SECONDS)) {
                throw new AssertionError("Both registration requests did not reach the insert concurrently.");
            }
            if (!continueInsert.await(10, TimeUnit.SECONDS)) {
                throw new AssertionError("Timed out waiting to release concurrent registration inserts.");
            }
            return invocation.callRealMethod();
        }).when(userRepository).insertIfAbsent(anyString(), anyString());

        var executor = Executors.newFixedThreadPool(2);
        try {
            var first = executor.submit(() -> mockMvc.perform(post("/api/auth/register").with(csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerJson("raceuser", "race@example.com", "hunter2222password")))
                    .andReturn());
            var second = executor.submit(() -> mockMvc.perform(post("/api/auth/register").with(csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(registerJson("raceuser", "race@example.com", "hunter2222password")))
                    .andReturn());

            assertThat(bothAtInsert.await(10, TimeUnit.SECONDS)).isTrue();
            continueInsert.countDown();

            var statuses = java.util.List.of(
                    first.get(20, TimeUnit.SECONDS).getResponse().getStatus(),
                    second.get(20, TimeUnit.SECONDS).getResponse().getStatus());
            assertThat(statuses).containsExactlyInAnyOrder(201, 409);

            Integer userCount = dsl.selectCount().from(DSL.table(DSL.name("identity", "users"))).fetchOne(0, Integer.class);
            assertThat(userCount).isEqualTo(1);
            verify(mailService, times(1)).sendEmailConfirmation(anyString(), anyString());
        } finally {
            continueInsert.countDown();
            executor.shutdownNow();
            assertThat(executor.awaitTermination(20, TimeUnit.SECONDS)).isTrue();
        }
    }

    @Test
    void registerNormalizesEmailToLowercase() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "Marcel@Example.com", "hunter2222password")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("marcel@example.com"));
    }

    @Test
    void registerBlankEmailReturnsBadRequest() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("ignored", "", "hunter2222password")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void registerEmailWithoutQualifiedDomainReturnsBadRequest() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "chloe@test", "hunter2222password")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void registerPasswordTooShortReturnsBadRequest() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "short")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void registerPasswordMatchingEmailReturnsBadRequest() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcelproust@example.com", "marcelproust@example.com")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void registerPasswordMatchingEmailCaseInsensitiveReturnsBadRequest() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("ignored", "Marcel@Example.com", "marcel@example.com")))
                .andExpect(status().isBadRequest());
    }

    // Non-regression for the "strict equality, not substring" decision: a passphrase containing
    // the email remains acceptable.
    @Test
    void registerPasswordContainingEmailIsAccepted() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("ignored", "marcel@example.com", "Marcel@example.com se souvient de Combray")))
                .andExpect(status().isCreated());
    }

    // Proves the reordering from breach-check-avant-verifications-bon-marche: a request invalid on
    // a cheap, local criterion must never reach the external HIBP call.
    @Test
    void registerPasswordMatchingEmailDoesNotCallBreachChecker() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("ignored", "marcel@example.com", "MARCEL@example.com")))
                .andExpect(status().isBadRequest());

        verify(passwordBreachChecker, never()).isCompromised(anyString());
    }

    @Test
    void registerDuplicateEmailDoesNotCallBreachCheckerForSecondRequest() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "differentpassword")))
                .andExpect(status().isConflict());

        verify(passwordBreachChecker, never()).isCompromised("differentpassword");
    }

    @Test
    void registerCompromisedPasswordReturnsUnprocessableEntity() throws Exception {
        when(passwordBreachChecker.isCompromised("hunter2222password")).thenReturn(true);

        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isUnprocessableEntity());

        Integer userCount = dsl.selectCount().from(DSL.table(DSL.name("identity", "users"))).fetchOne(0, Integer.class);
        assertThat(userCount).isZero();
    }

    // Fail-open: a HIBP outage/timeout must never block registration, since this is a
    // defense-in-depth check, not a hard dependency — see AuthService.checkPasswordNotCompromised.
    @Test
    void registerFailsOpenWhenCompromisedPasswordCheckerErrors() throws Exception {
        when(passwordBreachChecker.isCompromised("hunter2222password"))
                .thenThrow(new RuntimeException("HIBP unreachable"));

        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated());
    }

    @Test
    void registerWithoutCsrfTokenIsForbidden() throws Exception {
        mockMvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isForbidden());
    }

    @Test
    void registerIgnoresClientSuppliedRole() throws Exception {
        String bodyWithRole = """
                {"email":"roleinject@example.com","password":"hunter2222password","role":"ADMIN"}""";

        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(bodyWithRole))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.role").value("USER"));
    }

    @Test
    void loginWithCorrectCredentialsOpensSession(CapturedOutput output) throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("marcel@example.com", "hunter2222password")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("marcel@example.com"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.uuid").exists())
                .andExpect(jsonPath("$.username").value(org.hamcrest.Matchers.nullValue()));

        assertThat(output).contains("login_attempt outcome=success");
        assertThat(output).doesNotContain("User logged in");
    }

    @Test
    void loginIsCaseInsensitiveOnEmail() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("Marcel@Example.com", "hunter2222password")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(org.hamcrest.Matchers.nullValue()));
    }

    // Status only, not the ProblemDetail body — see the error-handling integration test.
    @Test
    void loginWithWrongPasswordReturnsUnauthorized(CapturedOutput output) throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("marcel@example.com", "wrong-password")))
                .andExpect(status().isUnauthorized());

        assertThat(output).contains("login_attempt outcome=failure reason=invalid_credentials");
        assertThat(output).doesNotContain("Authentication failed");
        assertThat(output).doesNotContain("marcel@example.com");
    }

    @Test
    void loginInvalidEmailFormatReturnsBadRequest() throws Exception {
        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("not-an-email", "whatever1")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void loginWithUnknownEmailReturnsUnauthorized() throws Exception {
        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("ghost@example.com", "whatever1")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unknownEmailAndWrongPasswordReturnIdenticalBody(CapturedOutput output) throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("identicalbody", "identicalbody@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        MvcResult wrongPassword = mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("identicalbody@example.com", "wrong-password-xyz")))
                .andExpect(status().isUnauthorized())
                .andReturn();

        MvcResult unknownUser = mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("ghost-user-xyz@example.com", "whatever-password")))
                .andExpect(status().isUnauthorized())
                .andReturn();

        assertThat(wrongPassword.getResponse().getContentAsString())
                .isEqualTo(unknownUser.getResponse().getContentAsString());
        assertThat(output.toString().lines()
                .filter(line -> line.contains("login_attempt outcome=failure reason=invalid_credentials")))
                .hasSize(2);
        assertThat(output).doesNotContain("ghost-user-xyz@example.com");
    }

    // Structural anti-enumeration guard, deliberately not a wall-clock timing test (noisy, flaky
    // either direction). Proves findByEmail() is reached exactly once in both cases,
    // exclusively through AuthUserDetailsService via AuthenticationManager: no manual pre-lookup
    // in AuthController/AuthService could ever short-circuit DaoAuthenticationProvider's own
    // timing-attack mitigation for an unknown email.
    @Test
    void unknownEmailAndWrongPasswordHitTheRepositoryTheExactSameNumberOfTimes() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("repocount", "repocount@example.com", "hunter2222password")))
                .andExpect(status().isCreated());
        clearInvocations(userRepository);

        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("repocount@example.com", "wrong-password")))
                .andExpect(status().isUnauthorized());
        verify(userRepository, times(1)).findByEmail("repocount@example.com");

        clearInvocations(userRepository);

        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("ghost-repocount@example.com", "whatever-password")))
                .andExpect(status().isUnauthorized());
        verify(userRepository, times(1)).findByEmail("ghost-repocount@example.com");
    }

    @Test
    void loginResponseNeverContainsPassword() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("loginnopass", "loginnopass@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("loginnopass@example.com", "hunter2222password")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    void loginWithoutCsrfTokenIsForbidden() throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("csrflogin", "csrflogin@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("csrflogin@example.com", "hunter2222password")))
                .andExpect(status().isForbidden());
    }

    @Test
    void sessionPersistenceFailureLogsErrorWithoutExceptionMessage(CapturedOutput output) throws Exception {
        mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("sessionerror", "sessionerror@example.com", "hunter2222password")))
                .andExpect(status().isCreated());

        doThrow(new IllegalStateException("sensitive exception detail"))
                .when(sessionPersister).persist(any(), any(HttpServletRequest.class), any(HttpServletResponse.class));

        assertThatThrownBy(() -> mockMvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("sessionerror@example.com", "hunter2222password"))))
                .hasRootCauseInstanceOf(IllegalStateException.class);

        assertThat(output).contains("login_attempt outcome=error exceptionType=IllegalStateException");
        assertThat(output).doesNotContain("sensitive exception detail");
    }

    @Test
    void logoutWithoutCsrfTokenIsForbidden() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("csrflogout", "csrflogout@example.com", "hunter2222password")))
                .andExpect(status().isCreated())
                .andReturn();

        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);

        mockMvc.perform(post("/api/auth/logout").session(session))
                .andExpect(status().isForbidden());
    }

    @Test
    void loginRotatesSessionId() throws Exception {
        MvcResult registerResult = mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("sessionrotation", "sessionrotation@example.com", "hunter2222password")))
                .andExpect(status().isCreated())
                .andReturn();

        MockHttpSession sessionAfterRegister = (MockHttpSession) registerResult.getRequest().getSession(false);
        String sessionIdAfterRegister = sessionAfterRegister.getId();

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login").with(csrf()).session(sessionAfterRegister)
                        // MockMvc attaches the session but does not send its id back as a browser would.
                        .with(request -> {
                            request.setRequestedSessionId(sessionIdAfterRegister);
                            return request;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson("sessionrotation@example.com", "hunter2222password")))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession sessionAfterLogin = (MockHttpSession) loginResult.getRequest().getSession(false);

        // Regression guard for the session-fixation fix: every successful authentication must
        // rotate the session id, even when a session already existed beforehand.
        assertThat(sessionAfterLogin.getId()).isNotEqualTo(sessionIdAfterRegister);
    }

    // A real bug found and fixed 2026-08-06 lived here: CsrfCookieFilter used to resolve the
    // deferred CSRF token BEFORE the controller ran, so the
    // token rotated by CsrfAuthenticationStrategy during register's auto-login (see SecurityConfig)
    // never actually got written to a Set-Cookie — the client was left with a deleted CSRF cookie
    // and no valid replacement, so the very next mutating request was rejected 403 before reaching
    // any business logic. No MockMvc integration test for this here: a full cookie-round-trip
    // attempt (bootstrap GET → register → second mutating call, all via real Set-Cookie headers
    // rather than .with(csrf())) reproduced the bug correctly in isolation, but turned out exactly
    // as order-dependent under MockMvc as the rotation test the 2026-08-02 audit had already tried
    // and dropped for the same reason (see git history of this file for that comment) — some other
    // test in this class leaves MockMvc's deferred-cookie resolution in a state where a fresh
    // anonymous GET stops getting a Set-Cookie at all. Covered instead by a deterministic unit test
    // with no Spring context (CsrfCookieFilterTest, config package) that exercises the exact fixed
    // logic — resolving both before and after the chain, picking up an attribute swapped mid-chain —
    // plus manual verification against the real running server (curl, before/after comparison).

    @Test
    void meWithoutSessionReturnsUnauthorized() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void meWithActiveSessionReturnsCurrentUser() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated())
                .andReturn();

        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.emailVerified").value(false));
    }

    @Test
    void logoutInvalidatesSession() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(registerJson("marcel", "marcel@example.com", "hunter2222password")))
                .andExpect(status().isCreated())
                .andReturn();

        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);

        mockMvc.perform(post("/api/auth/logout").with(csrf()).session(session))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isUnauthorized());
    }

    private String registerJson(String ignoredDisplayName, String email, String password) throws Exception {
        return objectMapper.writeValueAsString(new RegisterRequest(email, password));
    }

    private String loginJson(String email, String password) throws Exception {
        return objectMapper.writeValueAsString(new LoginRequest(email, password));
    }
}
