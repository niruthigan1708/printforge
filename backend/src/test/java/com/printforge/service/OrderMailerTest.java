package com.printforge.service;

import org.junit.jupiter.api.Test;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** The wording of the order emails. */
class OrderMailerTest {
  private final OrderMailer mailer = new OrderMailer(null, "PrintForge <no-reply@test>", "", "https://shop.example/", null);

  private static OrderNotification notification(OrderNotification.Kind kind, String detail) {
    return new OrderNotification(kind, 7L, "PF-1007", "Jane", "jane@example.com", detail);
  }

  @Test void theOrderPlacedEmailIncludesTheReceiptAndALink() {
    OrderNotification placed = notification(OrderNotification.Kind.PLACED, "  1 x Vase  Rs. 100.00\n\nTotal, to pay on delivery: Rs. 450.00");
    assertEquals("We have received your PrintForge order PF-1007", OrderMailer.subject(placed));
    assertThat(mailer.body(placed), allOf(startsWith("Hi Jane,"), containsString("1 x Vase"),
      containsString("Total, to pay on delivery: Rs. 450.00"), containsString("https://shop.example/orders/7")));
  }

  @Test void cancellationsSayWhoCancelledAndPassOnTheStudiosMessage() {
    assertThat(mailer.body(notification(OrderNotification.Kind.CANCELLED, null)), containsString("as you asked"));
    assertThat(mailer.body(notification(OrderNotification.Kind.CANCELLED_BY_STUDIO, null)),
      allOf(containsString("the studio has had to cancel"), not(containsString("Message from the studio"))));
    assertThat(mailer.body(notification(OrderNotification.Kind.CANCELLED_BY_STUDIO, "Out of filament")),
      containsString("Message from the studio:\nOut of filament"));
    assertEquals("Your PrintForge order PF-1007 has been cancelled", OrderMailer.subject(notification(OrderNotification.Kind.CANCELLED_BY_STUDIO, null)));
  }
}
