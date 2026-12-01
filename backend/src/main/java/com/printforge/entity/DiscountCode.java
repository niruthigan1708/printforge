package com.printforge.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;

/**
 * A code customers enter at checkout for money off the item subtotal (never the delivery fee).
 * Optional limits: a minimum subtotal, a last day, a total number of uses, and one use per
 * customer. The studio can switch a code off; codes that were used are kept for the order records.
 */
@Entity @Getter @Setter @NoArgsConstructor
@Table(name = "discount_code")
public class DiscountCode {
  public enum Type { PERCENT, AMOUNT }

  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  @Column(nullable = false, unique = true, length = 30) private String code;
  @Enumerated(EnumType.STRING) @Column(name = "discount_type", nullable = false, length = 10) private Type type;
  @Column(name = "discount_value", nullable = false, precision = 12, scale = 2) private BigDecimal value;
  @Column(precision = 12, scale = 2) private BigDecimal minSubtotal;
  private LocalDate expiresOn;
  private Integer maxUses;
  @Column(nullable = false) private int usedCount;
  @Column(nullable = false) private boolean oncePerCustomer = true;
  @Column(nullable = false) private boolean active = true;
  @Column(nullable = false) private Instant createdAt = Instant.now();

  /** Money off this item subtotal: a percentage rounded to cents, or a fixed amount capped at the subtotal. */
  public BigDecimal discountFor(BigDecimal subtotal) {
    BigDecimal off = type == Type.PERCENT
      ? subtotal.multiply(value).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
      : value;
    return off.min(subtotal).setScale(2, RoundingMode.HALF_UP);
  }

  public boolean isExpired(LocalDate today) { return expiresOn != null && today.isAfter(expiresOn); }

  public boolean isUsedUp() { return maxUses != null && usedCount >= maxUses; }
}
