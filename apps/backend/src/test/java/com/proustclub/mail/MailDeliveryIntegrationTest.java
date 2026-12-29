package com.proustclub.mail;

import com.proustclub.TestcontainersConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class MailDeliveryIntegrationTest {

    @Test
    void deliversConfirmationToTestSenderOnlyAfterCommit(@Autowired MailService mailService,
                                                        @Autowired JavaMailSender sender,
                                                        @Autowired TransactionTemplate transactions) {
        assertThat(mockingDetails(sender).isMock()).isTrue();
        transactions.executeWithoutResult(status -> {
            mailService.sendEmailConfirmation("reader@example.com", "test-token");
            verifyNoInteractions(sender);
        });

        verify(sender).send(argThat((SimpleMailMessage message) ->
                "reader@example.com".equals(message.getTo()[0])
                        && message.getText().contains("/confirm-email?token=test-token")));
    }
}
