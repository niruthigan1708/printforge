package com.printforge.dto;

import com.printforge.entity.DiscountCode;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** A discount code as the studio sees it, with how often it has been used. */
public record DiscountCodeResponse(Long id, String code, String type, BigDecimal value, BigDecimal minSubtotal, LocalDate expiresOn,
                                   Integer maxUses, int usedCount, boolean oncePerCustomer, boolean active, boolean expired, Instant createdAt) {
  public static DiscountCodeResponse from(DiscountCode code, LocalDate today) {
    return new DiscountCodeResponse(code.getId(), code.getCode(), code.getType().name(), code.getValue(), code.getMinSubtotal(), code.getExpiresOn(),
      code.getMaxUses(), code.getUsedCount(), code.isOncePerCustomer(), code.isActive(), code.isExpired(today), code.getCreatedAt());
  }
}
