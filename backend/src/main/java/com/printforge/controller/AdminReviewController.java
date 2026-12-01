package com.printforge.controller;

import com.printforge.dto.PageResponse;
import com.printforge.dto.ReviewResponse;
import com.printforge.dto.ReviewVisibilityRequest;
import com.printforge.service.ReviewService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

/** Review moderation: hidden reviews disappear from the shop and from the product's rating. */
@RestController @RequestMapping("/api/admin/reviews") @RequiredArgsConstructor
public class AdminReviewController {
  private final ReviewService service;

  @GetMapping public PageResponse<ReviewResponse> all(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
    return service.all(PageResponse.newestFirst(page, size));
  }

  @PutMapping("/{id}/visibility") public ReviewResponse visibility(@PathVariable Long id, @Valid @RequestBody ReviewVisibilityRequest request) {
    return service.setHidden(id, request.hidden());
  }
}
