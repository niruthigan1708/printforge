package com.printforge.dto;

/**
 * The signed-in customer's relationship to a product's reviews.
 *
 * @param canReview true once they have received an order containing the product
 * @param review    their existing review (possibly hidden by the studio), or null
 */
public record MyReviewResponse(boolean canReview, ReviewResponse review) { }
