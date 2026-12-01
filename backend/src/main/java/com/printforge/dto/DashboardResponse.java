package com.printforge.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * @param deliveryIssues      delivered orders whose customer reported non-delivery and that are not yet resolved
 * @param orderRating         average of the customers' 1-5 order ratings; null when none has been given
 * @param orderRatings        how many orders have been rated
 * @param productReviews      how many product reviews are visible in the shop
 */
public record DashboardResponse(long totalProducts, long totalOrders, long pendingOrders, long deliveryIssues, long customRequests, BigDecimal revenue,
                                Double orderRating, long orderRatings, long productReviews,
                                List<OrderResponse> recentOrders, List<CustomPrintRequestResponse> recentCustomRequests) { }
