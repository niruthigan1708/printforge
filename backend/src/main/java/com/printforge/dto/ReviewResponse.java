package com.printforge.dto;

import com.printforge.entity.ProductReview;
import java.time.Instant;

/**
 * A product review. In the shop the author appears as first name and last initial ("Jane D.");
 * the admin view adds the full name, email and product.
 */
public record ReviewResponse(Long id, Long productId, String productName, int rating, String comment, String authorName, String authorEmail,
                             boolean hidden, Instant createdAt, Instant updatedAt) {

  public static ReviewResponse forShop(ProductReview review) {
    return new ReviewResponse(review.getId(), review.getProduct().getId(), null, review.getRating(), review.getComment(),
      shortName(review.getCustomer().getName()), null, review.isHidden(), review.getCreatedAt(), review.getUpdatedAt());
  }

  public static ReviewResponse forAdmin(ProductReview review) {
    return new ReviewResponse(review.getId(), review.getProduct().getId(), review.getProduct().getName(), review.getRating(), review.getComment(),
      review.getCustomer().getName(), review.getCustomer().getEmail(), review.isHidden(), review.getCreatedAt(), review.getUpdatedAt());
  }

  /** "Jane Doe" becomes "Jane D.", a single name stays as it is. */
  static String shortName(String name) {
    if (name == null || name.isBlank()) return "Customer";
    String[] parts = name.strip().split("\s+");
    if (parts.length == 1) return parts[0];
    return parts[0] + " " + parts[parts.length - 1].charAt(0) + ".";
  }
}
