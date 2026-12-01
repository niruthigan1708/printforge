package com.printforge.controller;

import com.printforge.dto.DiscountActiveRequest;
import com.printforge.dto.DiscountCodeRequest;
import com.printforge.dto.DiscountCodeResponse;
import com.printforge.dto.PageResponse;
import com.printforge.service.DiscountService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** The studio's discount codes: newest first, created here and switched on or off (never deleted). */
@RestController @RequestMapping("/api/admin/discount-codes") @RequiredArgsConstructor
public class AdminDiscountController {
  private final DiscountService service;

  @GetMapping public PageResponse<DiscountCodeResponse> all(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
    return service.all(PageResponse.newestFirst(page, size));
  }

  @PostMapping @ResponseStatus(HttpStatus.CREATED)
  public DiscountCodeResponse create(@Valid @RequestBody DiscountCodeRequest request) { return service.create(request); }

  @PutMapping("/{id}/active") public DiscountCodeResponse active(@PathVariable Long id, @Valid @RequestBody DiscountActiveRequest request) {
    return service.setActive(id, request.active());
  }
}
