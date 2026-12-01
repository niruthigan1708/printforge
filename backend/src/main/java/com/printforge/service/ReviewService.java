package com.printforge.service;

import com.printforge.dto.*;
import com.printforge.entity.*;
import com.printforge.repository.OrderRepository;
import com.printforge.repository.ProductRepository;
import com.printforge.repository.ProductReviewRepository;
import com.printforge.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;

/**
 * Product reviews. Only customers who have received the product (an order containing it that they
 * confirmed, or that counts as received after the reporting window) can review it, once; they can
 * change or delete their review later. The studio moderates by hiding reviews.
 */
@Service @RequiredArgsConstructor
public class ReviewService {
  private final ProductReviewRepository reviews;
  private final ProductRepository products;
  private final OrderRepository orders;
  private final UserRepository users;

  /** A product's visible reviews, newest first. */
  @Transactional(readOnly = true)
  public PageResponse<ReviewResponse> forProduct(Long productId, Pageable pageable) {
    return PageResponse.from(reviews.findByProductAndHiddenFalse(activeProduct(productId), pageable), ReviewResponse::forShop);
  }

  /** Whether the caller can review the product, and their review if they wrote one. Anonymous callers cannot review. */
  @Transactional(readOnly = true)
  public MyReviewResponse mine(String email, Long productId) {
    Product product = activeProduct(productId);
    if (email == null) return new MyReviewResponse(false, null);
    User customer = users.findByEmailIgnoreCase(email).orElse(null);
    if (customer == null) return new MyReviewResponse(false, null);
    ReviewResponse existing = reviews.findByProductAndCustomer(product, customer).map(ReviewResponse::forShop).orElse(null);
    return new MyReviewResponse(hasReceived(customer, product), existing);
  }

  /** Creates or updates the caller's review. Editing a hidden review keeps it hidden. */
  @Transactional
  public ReviewResponse save(String email, Long productId, RatingRequest request) {
    Product product = activeProduct(productId);
    User customer = customer(email);
    if (!hasReceived(customer, product)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN,
        "You can review a product once you have received it. If it has arrived, confirm receipt on your order page first.");
    }
    Instant now = Instant.now();
    ProductReview review = reviews.findByProductAndCustomer(product, customer).orElseGet(() -> {
      ProductReview created = new ProductReview();
      created.setProduct(product);
      created.setCustomer(customer);
      created.setCreatedAt(now);
      return created;
    });
    review.setRating(request.rating());
    String comment = request.comment();
    review.setComment(comment == null || comment.isBlank() ? null : comment.strip());
    review.setUpdatedAt(now);
    try {
      return ReviewResponse.forShop(reviews.saveAndFlush(review));
    } catch (DataIntegrityViolationException e) {
      // Two first reviews submitted at the same moment: the unique key let only one in.
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Your review was already saved. Please reload the page.");
    }
  }

  @Transactional
  public void delete(String email, Long productId) {
    Product product = products.findById(productId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    reviews.findByProductAndCustomer(product, customer(email)).ifPresent(reviews::delete);
  }

  /** Every review, newest first, for moderation. */
  @Transactional(readOnly = true)
  public PageResponse<ReviewResponse> all(Pageable pageable) { return PageResponse.from(reviews.findAllBy(pageable), ReviewResponse::forAdmin); }

  @Transactional
  public ReviewResponse setHidden(Long id, boolean hidden) {
    ProductReview review = reviews.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Review not found"));
    review.setHidden(hidden);
    return ReviewResponse.forAdmin(review);
  }

  private boolean hasReceived(User customer, Product product) {
    Instant now = Instant.now();
    return orders.findDeliveredContaining(customer, product.getId()).stream().anyMatch(order -> order.countsAsReceived(now));
  }

  private Product activeProduct(Long id) {
    return products.findById(id).filter(Product::isActive).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
  }

  private User customer(String email) {
    return users.findByEmailIgnoreCase(email).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
  }
}
