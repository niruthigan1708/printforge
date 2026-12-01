package com.printforge.controller;

import com.printforge.dto.MyReviewResponse;
import com.printforge.dto.PageResponse;
import com.printforge.dto.RatingRequest;
import com.printforge.dto.ReviewResponse;
import com.printforge.service.ReviewService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** Reviews of one product. Reading is public; writing needs a signed-in customer who received it. */
@RestController @RequestMapping("/api/products/{productId}/reviews") @RequiredArgsConstructor
public class ReviewController {
  private final ReviewService service;

  /** Visible reviews, newest first, paged: ?page=0&size=10 (max 100). */
  @GetMapping public PageResponse<ReviewResponse> list(@PathVariable Long productId, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
    return service.forProduct(productId, PageResponse.newestFirst(page, size));
  }

  /** Public like the rest of GET /api/products, so it also answers anonymous visitors (canReview false). */
  @GetMapping("/mine") public MyReviewResponse mine(Authentication auth, @PathVariable Long productId) {
    boolean signedIn = auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken);
    return service.mine(signedIn ? auth.getName() : null, productId);
  }

  /** Creates or replaces the caller's review: { rating: 1-5, comment?: string }. */
  @PutMapping("/mine") public ReviewResponse save(Authentication auth, @PathVariable Long productId, @Valid @RequestBody RatingRequest request) {
    return service.save(auth.getName(), productId, request);
  }

  @DeleteMapping("/mine") public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long productId) {
    service.delete(auth.getName(), productId);
    return ResponseEntity.noContent().build();
  }
}
