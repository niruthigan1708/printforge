package com.printforge.service;

import com.printforge.entity.Order;
import com.printforge.entity.OrderItem;
import java.math.BigDecimal;
import java.util.Locale;

/**
 * Something a customer should be emailed about. Published inside the transaction that made the
 * change and delivered by {@link OrderMailer} after it commits.
 *
 * @param detail the order summary (PLACED), the tracking number (SHIPPED, RESHIPPED), the studio's
 *               message (ISSUE_RESOLVED, and optionally CANCELLED_BY_STUDIO), otherwise null
 */
public record OrderNotification(Kind kind, Long orderId, String orderNumber, String name, String email, String detail) {
  public enum Kind { PLACED, CANCELLED, CANCELLED_BY_STUDIO, SHIPPED, DELIVERED, RESHIPPED, ISSUE_RESOLVED }

  public static OrderNotification of(Kind kind, Order order, String detail) {
    return new OrderNotification(kind, order.getId(), order.getOrderNumber(), order.getCustomer().getName(), order.getCustomer().getEmail(), detail);
  }

  /** The order-placed email, with what was ordered, the total and where it is going. */
  public static OrderNotification placed(Order order) {
    return of(Kind.PLACED, order, summary(order));
  }

  /**
   * A plain-text receipt, built while the order is still attached to the session (the email is
   * written after the transaction commits).
   */
  static String summary(Order order) {
    StringBuilder text = new StringBuilder();
    for (OrderItem item : order.getItems()) {
      text.append("  ").append(item.getQuantity()).append(" x ").append(item.getProductName())
        .append("  ").append(money(item.getSubtotal())).append('\n');
    }
    if (order.getDiscountCode() != null) {
      text.append("\nDiscount (").append(order.getDiscountCode().getCode()).append("): -").append(money(order.getDiscountAmount()));
    }
    boolean freeDelivery = order.getDeliveryFee() == null || order.getDeliveryFee().signum() == 0;
    text.append("\nDelivery: ").append(freeDelivery ? "Free" : money(order.getDeliveryFee()))
      .append("\nTotal, to pay on delivery: ").append(money(order.getTotalAmount()))
      .append("\n\nDelivering to:\n  ").append(order.getShippingName()).append(", ").append(order.getShippingPhone())
      .append("\n  ").append(order.getShippingAddress())
      .append("\n  ").append(order.getShippingCity()).append(' ').append(order.getShippingPostalCode());
    return text.toString();
  }

  static String money(BigDecimal amount) {
    return String.format(Locale.ROOT, "Rs. %,.2f", amount == null ? BigDecimal.ZERO : amount);
  }
}
