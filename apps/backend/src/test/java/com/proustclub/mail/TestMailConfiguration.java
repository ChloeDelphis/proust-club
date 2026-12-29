package com.proustclub.mail;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockReset;

import static org.mockito.Mockito.mock;

// Deliberately scanned from src/test so every full application context replaces SMTP,
// including tests that register users only as setup.
@Configuration(proxyBeanMethods = false)
class TestMailConfiguration {

    @Bean
    JavaMailSender mailSender() {
        return mock(JavaMailSender.class, MockReset.after());
    }
}
