package com.printforge.service;

import com.printforge.entity.Order;

/**
 * Something a customer should be emailed about. Published inside the transaction that made the
 * change and delivered by {@link OrderMailer} after it commits.
 *
 * @param detail the tracking number (SHIPPED, RESHIPPED) or the studio's message (ISSUE_RESOLVED)
 */
public record OrderNotification(Kind kind, Long orderId, String orderNumber, String name, String email, String detail) {
  public enum Kind { SHIPPED, DELIVERED, RESHIPPED, ISSUE_RESOLVED }

  public static OrderNotification of(Kind kind, Order order, String detail) {
    return new OrderNotification(kind, order.getId(), order.getOrderNumber(), order.getCustomer().getName(), order.getCustomer().getEmail(), detail);
  }
}
