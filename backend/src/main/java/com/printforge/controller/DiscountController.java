package com.printforge.controller;

import com.printforge.dto.DiscountCheckRequest;
import com.printforge.dto.DiscountCheckResponse;
import com.printforge.service.DiscountService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** Customers check a discount code against their cart before placing the order. */
@RestController @RequestMapping("/api/discount-codes") @RequiredArgsConstructor
public class DiscountController {
  private final DiscountService service;

  @PostMapping("/check") public DiscountCheckResponse check(Authentication auth, @Valid @RequestBody DiscountCheckRequest request) {
    return service.check(auth.getName(), request.code(), request.subtotal());
  }
}
