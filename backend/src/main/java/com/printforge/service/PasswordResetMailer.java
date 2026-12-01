package com.printforge.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Delivers password reset links by email over SMTP (configured with MAIL_HOST etc.). When no SMTP
 * server is configured, as in local development, the link is written to the log instead so the
 * flow can still be used; a warning says so, because a production setup must configure SMTP.
 *
 * <p>The email goes out in the background ({@link MailQueue}) once the token is saved. The request
 * therefore answers just as fast whether or not the account exists, so its timing cannot reveal
 * who has an account, and a slow mail server never holds the request (or its database
 * transaction) open.
 */
@Component
public class PasswordResetMailer {
  private static final Logger log = LoggerFactory.getLogger(PasswordResetMailer.class);
  private final ObjectProvider<JavaMailSender> mailSender;
  private final String from;
  private final MailQueue queue;

  private final boolean smtpConfigured;

  public PasswordResetMailer(ObjectProvider<JavaMailSender> mailSender, @Value("${app.mail.from:PrintForge <no-reply@printforge.local>}") String from,
                             @Value("${spring.mail.host:}") String smtpHost, MailQueue queue) {
    this.mailSender = mailSender;
    this.from = from;
    this.queue = queue;
    // application.yml always defines spring.mail.host (as ${MAIL_HOST:}), and Spring Boot creates a
    // mail sender whenever the property exists, even when empty. Decide by the value instead.
    this.smtpConfigured = smtpHost != null && !smtpHost.isBlank();
  }

  /** After the token is committed, hand the email to the background queue. */
  @TransactionalEventListener(fallbackExecution = true)
  public void onResetRequested(PasswordResetEmail email) {
    queue.submit("the password reset email to " + email.email(), () -> send(email));
  }

  /** Sends (or, without SMTP, logs) one reset link. Runs on a mail thread. */
  public void send(PasswordResetEmail email) {
    JavaMailSender sender = smtpConfigured ? mailSender.getIfAvailable() : null;
    if (sender == null) {
      log.warn("SMTP is not configured (MAIL_HOST unset), so the password reset link for {} is logged instead of emailed: {}", email.email(), email.link());
      return;
    }
    SimpleMailMessage message = new SimpleMailMessage();
    message.setFrom(from);
    message.setTo(email.email());
    message.setSubject("Reset your PrintForge password");
    message.setText("Hi " + email.name() + ",\n\n"
      + "Someone (hopefully you) asked to reset the password for your PrintForge account.\n"
      + "Open this link within " + email.validMinutes() + " minutes to choose a new password:\n\n"
      + email.link() + "\n\n"
      + "If you did not ask for this, you can ignore this email; your password stays the same.\n");
    try {
      sender.send(message);
    } catch (MailException e) {
      // Don't tell the requester (that would reveal whether the account exists); make it visible to operators.
      log.error("Could not send the password reset email to {}", email.email(), e);
    }
  }
}
