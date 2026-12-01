package com.printforge.dto;

/** A product's average star rating over its visible reviews; average is null when there are none. */
public record RatingSummary(Double average, long count) {
  public static final RatingSummary NONE = new RatingSummary(null, 0);
}
