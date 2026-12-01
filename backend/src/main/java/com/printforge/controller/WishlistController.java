package com.printforge.controller;

import com.printforge.dto.ProductResponse;
import com.printforge.service.WishlistService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.List;

/** The signed-in customer's saved products. Saving and removing are idempotent and return 204. */
@RestController @RequestMapping("/api/wishlist") @RequiredArgsConstructor
public class WishlistController {
  private final WishlistService service;

  @GetMapping public List<ProductResponse> products(Authentication auth) { return service.products(auth.getName()); }

  @GetMapping("/ids") public List<Long> ids(Authentication auth) { return service.ids(auth.getName()); }

  @PutMapping("/{productId}") @ResponseStatus(HttpStatus.NO_CONTENT)
  public void add(Authentication auth, @PathVariable Long productId) { service.add(auth.getName(), productId); }

  @DeleteMapping("/{productId}") @ResponseStatus(HttpStatus.NO_CONTENT)
  public void remove(Authentication auth, @PathVariable Long productId) { service.remove(auth.getName(), productId); }
}
