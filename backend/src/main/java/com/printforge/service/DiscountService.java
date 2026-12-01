package com.printforge.service;

import com.printforge.dto.DiscountCheckResponse;
import com.printforge.dto.DiscountCodeRequest;
import com.printforge.dto.DiscountCodeResponse;
import com.printforge.dto.PageResponse;
import com.printforge.entity.DiscountCode;
import com.printforge.entity.Order;
import com.printforge.entity.OrderStatus;
import com.printforge.entity.User;
import com.printforge.repository.DiscountCodeRepository;
import com.printforge.repository.OrderRepository;
import com.printforge.repository.UserRepository;
import com.printforge.security.SlidingWindowLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Locale;

/**
 * Discount codes: the studio creates and switches them off; customers check one against their cart
 * and use it when ordering.
 *
 * <p>Every rule is checked again when the order is placed, with the code's row locked, so the last
 * use of a limited code goes to exactly one order. A cancelled order gives its use back. Checking
 * codes is rate-limited per customer, so codes cannot be found by guessing.
 */
@Service
public class DiscountService {
  /** Code checks allowed per customer in the window. */
  private static final int MAX_CHECKS = 20;

  private final DiscountCodeRepository codes;
  private final OrderRepository orders;
  private final UserRepository users;
  private final ZoneId zone;
  private final SlidingWindowLimiter checks = new SlidingWindowLimiter(Duration.ofMinutes(15));

  public DiscountService(DiscountCodeRepository codes, OrderRepository orders, UserRepository users,
                         @Value("${app.time-zone:Asia/Colombo}") String zone) {
    this.codes = codes;
    this.orders = orders;
    this.users = users;
    this.zone = ZoneId.of(zone);
  }

  private LocalDate today() { return LocalDate.now(zone); }

  static String normalize(String code) { return code == null ? "" : code.strip().toUpperCase(Locale.ROOT); }

  // ---- customers ------------------------------------------------------------------------------

  /** Whether a code works on a cart with this item subtotal, and how much it takes off. Nothing is used up. */
  @Transactional(readOnly = true)
  public DiscountCheckResponse check(String email, String code, BigDecimal subtotal) {
    if (!checks.tryAcquire(email.toLowerCase(Locale.ROOT), MAX_CHECKS)) {
      throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many codes tried. Please wait a few minutes and try again.");
    }
    User customer = users.findByEmailIgnoreCase(email).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    DiscountCode discount = codes.findByCode(normalize(code)).orElseThrow(DiscountService::notValid);
    validate(discount, customer, subtotal);
    return new DiscountCheckResponse(discount.getCode(), describe(discount), discount.discountFor(subtotal));
  }

  /**
   * Puts a code on an order being placed: checks every rule with the code locked, counts the use,
   * and records the money off. Call after the order's item subtotal is known.
   */
  @Transactional
  public void apply(Order order, String code) {
    DiscountCode discount = codes.findByCodeForUpdate(normalize(code)).orElseThrow(DiscountService::notValid);
    validate(discount, order.getCustomer(), order.getSubtotal());
    discount.setUsedCount(discount.getUsedCount() + 1);
    order.setDiscountCode(discount);
    order.setDiscountAmount(discount.discountFor(order.getSubtotal()));
  }

  /** A cancelled order gives its use of the code back. */
  @Transactional
  public void release(Order order) {
    if (order.getDiscountCode() == null) return;
    codes.findByIdForUpdate(order.getDiscountCode().getId())
      .ifPresent(discount -> discount.setUsedCount(Math.max(0, discount.getUsedCount() - 1)));
  }

  private void validate(DiscountCode discount, User customer, BigDecimal subtotal) {
    if (!discount.isActive()) throw notValid();
    if (discount.isExpired(today())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This discount code has expired.");
    if (discount.isUsedUp()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This discount code has been fully used.");
    if (discount.getMinSubtotal() != null && subtotal.compareTo(discount.getMinSubtotal()) < 0) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This code needs an order of at least " + OrderNotification.money(discount.getMinSubtotal()) + " before delivery.");
    }
    if (discount.isOncePerCustomer() && orders.existsByCustomerAndDiscountCodeAndStatusNot(customer, discount, OrderStatus.CANCELLED)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You have already used this discount code.");
    }
  }

  /** Unknown and switched-off codes get the same answer, so the response does not reveal which codes exist. */
  private static ResponseStatusException notValid() {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, "This discount code is not valid.");
  }

  static String describe(DiscountCode discount) {
    return discount.getType() == DiscountCode.Type.PERCENT
      ? discount.getValue().stripTrailingZeros().toPlainString() + "% off your items"
      : OrderNotification.money(discount.getValue()) + " off your items";
  }

  // ---- studio ---------------------------------------------------------------------------------

  @Transactional(readOnly = true)
  public PageResponse<DiscountCodeResponse> all(Pageable pageable) {
    LocalDate today = today();
    return PageResponse.from(codes.findAll(pageable), code -> DiscountCodeResponse.from(code, today));
  }

  @Transactional
  public DiscountCodeResponse create(DiscountCodeRequest request) {
    String code = normalize(request.code());
    if (request.type() == DiscountCode.Type.PERCENT && request.value().compareTo(BigDecimal.valueOf(100)) > 0) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A percentage discount cannot be more than 100%.");
    }
    if (request.expiresOn() != null && request.expiresOn().isBefore(today())) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The last day cannot be in the past.");
    }
    if (codes.existsByCode(code)) throw new ResponseStatusException(HttpStatus.CONFLICT, "A discount code " + code + " already exists.");
    DiscountCode discount = new DiscountCode();
    discount.setCode(code);
    discount.setType(request.type());
    discount.setValue(request.value().setScale(2, RoundingMode.HALF_UP));
    discount.setMinSubtotal(request.minSubtotal() == null || request.minSubtotal().signum() == 0 ? null : request.minSubtotal().setScale(2, RoundingMode.HALF_UP));
    discount.setExpiresOn(request.expiresOn());
    discount.setMaxUses(request.maxUses());
    discount.setOncePerCustomer(request.oncePerCustomerOrDefault());
    try {
      return DiscountCodeResponse.from(codes.saveAndFlush(discount), today());
    } catch (DataIntegrityViolationException e) {
      // Two admins creating the same code at once: the unique constraint decides.
      throw new ResponseStatusException(HttpStatus.CONFLICT, "A discount code " + code + " already exists.");
    }
  }

  /** Codes are switched off rather than deleted, so orders that used them keep their record. */
  @Transactional
  public DiscountCodeResponse setActive(Long id, boolean active) {
    DiscountCode discount = codes.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Discount code not found"));
    discount.setActive(active);
    return DiscountCodeResponse.from(discount, today());
  }
}
