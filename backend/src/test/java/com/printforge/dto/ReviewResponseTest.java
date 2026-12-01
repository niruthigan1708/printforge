package com.printforge.dto;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Reviewers appear in the shop by first name and last initial, never by full name or email. */
class ReviewResponseTest {
  @Test void shortensNames() {
    assertEquals("Jane D.", ReviewResponse.shortName("Jane Doe"));
    assertEquals("Jane D.", ReviewResponse.shortName("  Jane   Mary  Doe "));
    assertEquals("Jane", ReviewResponse.shortName("Jane"));
    assertEquals("Customer", ReviewResponse.shortName("  "));
    assertEquals("Customer", ReviewResponse.shortName(null));
  }
}
