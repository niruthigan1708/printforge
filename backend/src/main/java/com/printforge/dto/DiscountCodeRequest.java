package com.printforge.dto;

import com.printforge.entity.DiscountCode;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * A new discount code from the studio. The code is stored upper-case.
 *
 * @param value          a percentage (up to 100) for PERCENT, an amount in rupees for AMOUNT
 * @param minSubtotal    optional smallest item subtotal the code works on
 * @param expiresOn      optional last day the code works, in the shop's time zone
 * @param maxUses        optional total number of orders that can use it
 * @param oncePerCustomer optional, default true: each customer can use the code once
 */
public record DiscountCodeRequest(
  @NotBlank @Pattern(regexp = "^[A-Za-z0-9_-]{3,30}$", message = "Use 3 to 30 letters, numbers, dashes or underscores") String code,
  @NotNull DiscountCode.Type type,
  @NotNull @DecimalMin(value = "0.01") @DecimalMax("1000000") @Digits(integer = 10, fraction = 2) BigDecimal value,
  @DecimalMin("0") @DecimalMax("10000000") @Digits(integer = 10, fraction = 2) BigDecimal minSubtotal,
  LocalDate expiresOn,
  @Min(1) @Max(1_000_000) Integer maxUses,
  Boolean oncePerCustomer) {

  /** Unless told otherwise, each customer can use a code once. */
  public boolean oncePerCustomerOrDefault() { return oncePerCustomer == null || oncePerCustomer; }
}
