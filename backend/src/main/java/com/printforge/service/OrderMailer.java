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
 * Emails customers when something happens to their order that they need to know about: it was
 * placed or cancelled, it shipped, it was delivered, it was sent again, or their delivery problem
 * was resolved.
 *
 * <p>Listens for {@link OrderNotification}s only after the change has been committed, so a
 * customer is never told about a change that was then rolled back, and a mail failure never undoes
 * the change. Without SMTP (MAIL_HOST unset, as in local development) the email is logged instead.
 *
 * <p>The email itself goes out in the background ({@link MailQueue}), so placing an order or
 * changing its status answers as soon as the change is saved. Waiting for the mail server here
 * used to make a slow or hung server look like a failed checkout, which customers then retried
 * (placing the order twice).
 */
@Component
public class OrderMailer {
  private static final Logger log = LoggerFactory.getLogger(OrderMailer.class);
  private final ObjectProvider<JavaMailSender> mailSender;
  private final String from;
  private final String frontendUrl;
  private final boolean smtpConfigured;
  private final MailQueue queue;

  public OrderMailer(ObjectProvider<JavaMailSender> mailSender,
                     @Value("${app.mail.from:PrintForge <no-reply@printforge.local>}") String from,
                     @Value("${spring.mail.host:}") String smtpHost,
                     @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl,
                     MailQueue queue) {
    this.mailSender = mailSender;
    this.queue = queue;
    this.from = from;
    this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    // As in PasswordResetMailer: the property always exists, so decide by its value.
    this.smtpConfigured = smtpHost != null && !smtpHost.isBlank();
  }

  /** After the change is committed, hand the email to the background queue. */
  @TransactionalEventListener
  public void onOrderChanged(OrderNotification notification) {
    queue.submit("the " + notification.kind() + " email for order " + notification.orderNumber(), () -> send(notification));
  }

  /** Sends (or, without SMTP, logs) one order email. Runs on a mail thread. */
  public void send(OrderNotification notification) {
    String subject = subject(notification);
    String body = body(notification);
    JavaMailSender sender = smtpConfigured ? mailSender.getIfAvailable() : null;
    if (sender == null) {
      log.info("SMTP is not configured (MAIL_HOST unset), so this order email to {} is logged instead: {}\n{}", notification.email(), subject, body);
      return;
    }
    SimpleMailMessage message = new SimpleMailMessage();
    message.setFrom(from);
    message.setTo(notification.email());
    message.setSubject(subject);
    message.setText(body);
    try {
      sender.send(message);
    } catch (MailException e) {
      // The order change is already saved; the customer still sees it on the site.
      log.error("Could not send the {} email for order {} to {}", notification.kind(), notification.orderNumber(), notification.email(), e);
    }
  }

  static String subject(OrderNotification n) {
    return switch (n.kind()) {
      case PLACED -> "We have received your PrintForge order " + n.orderNumber();
      case CANCELLED, CANCELLED_BY_STUDIO -> "Your PrintForge order " + n.orderNumber() + " has been cancelled";
      case SHIPPED -> "Your PrintForge order " + n.orderNumber() + " is on its way";
      case DELIVERED -> "Your PrintForge order " + n.orderNumber() + " has been delivered";
      case RESHIPPED -> "We have sent your PrintForge order " + n.orderNumber() + " again";
      case ISSUE_RESOLVED -> "Update on your delivery problem with order " + n.orderNumber();
    };
  }

  String body(OrderNotification n) {
    String link = frontendUrl + "/orders/" + n.orderId();
    String detail = switch (n.kind()) {
      case PLACED -> "Thank you for your order! It is in the studio queue, and we will email you again when it ships.\n\n"
        + "Order " + n.orderNumber() + ":\n" + n.detail();
      case CANCELLED -> "Your order has been cancelled, as you asked. You will not be charged anything.";
      case CANCELLED_BY_STUDIO -> "We are sorry: the studio has had to cancel your order. You will not be charged anything."
        + (n.detail() == null ? " If you have any questions, please contact us." : "\n\nMessage from the studio:\n" + n.detail());
      case SHIPPED -> "Your order has been dispatched. Tracking number: " + n.detail() + ".";
      case DELIVERED -> "Your order has been marked as delivered. Please let us know whether it arrived:"
        + " you can confirm it, or tell us if it did not, from your order page within 14 days.";
      case RESHIPPED -> "We are sorry your order did not arrive. We have sent it again with tracking number " + n.detail() + ".";
      case ISSUE_RESOLVED -> "The studio has responded to your delivery problem:\n\n" + n.detail();
    };
    return "Hi " + n.name() + ",\n\n" + detail + "\n\nView your order: " + link + "\n\nThank you for shopping with PrintForge.\n";
  }
}
