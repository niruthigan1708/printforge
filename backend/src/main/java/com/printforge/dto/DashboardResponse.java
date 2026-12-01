package com.printforge.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * @param deliveryIssues      delivered orders whose customer reported non-delivery and that are not yet resolved
 * @param orderRating         average of the customers' 1-5 order ratings; null when none has been given
 * @param orderRatings        how many orders have been rated
 * @param productReviews      how many product reviews are visible in the shop
 * @param salesByDay          one entry per day for the last {@code SALES_DAYS} days, oldest first, including days with no sales
 * @param topProducts         the best sellers over the same days, by units sold
 */
public record DashboardResponse(long totalProducts, long totalOrders, long pendingOrders, long deliveryIssues, long customRequests, BigDecimal revenue,
                                Double orderRating, long orderRatings, long productReviews,
                                List<DailySales> salesByDay, List<TopProduct> topProducts,
                                List<OrderResponse> recentOrders, List<CustomPrintRequestResponse> recentCustomRequests) {
  public static final int SALES_DAYS = 30;
}
