package com.printforge.service;

import com.printforge.dto.CustomPrintRequestResponse;
import com.printforge.dto.DailySales;
import com.printforge.dto.DashboardResponse;
import com.printforge.dto.OrderResponse;
import com.printforge.dto.TopProduct;
import com.printforge.entity.OrderStatus;
import com.printforge.repository.CustomPrintRequestRepository;
import com.printforge.repository.OrderItemRepository;
import com.printforge.repository.OrderRepository;
import com.printforge.repository.ProductRepository;
import com.printforge.repository.ProductReviewRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * Dashboard figures come from aggregate queries (counts, a SUM, two top-5 lookups) rather than
 * loading every order and request into memory, so the page stays fast as history grows. The sales
 * chart reads only the last 30 days' order totals and buckets them by day in the shop's time zone
 * (doing it here rather than in SQL keeps the day boundaries right whatever the database's zone).
 */
@Service
public class DashboardService {
  private static final int TOP_PRODUCTS = 5;

  private final ProductRepository products;
  private final OrderRepository orders;
  private final OrderItemRepository orderItems;
  private final CustomPrintRequestRepository customPrints;
  private final ProductReviewRepository reviews;
  private final ZoneId zone;
  private final Clock clock;

  public DashboardService(ProductRepository products, OrderRepository orders, OrderItemRepository orderItems,
                          CustomPrintRequestRepository customPrints, ProductReviewRepository reviews,
                          @Value("${app.time-zone:Asia/Colombo}") String zone) {
    this.products = products;
    this.orders = orders;
    this.orderItems = orderItems;
    this.customPrints = customPrints;
    this.reviews = reviews;
    this.zone = ZoneId.of(zone);
    this.clock = Clock.systemUTC();
  }

  @Transactional(readOnly = true)
  public DashboardResponse summary() {
    LocalDate today = LocalDate.now(clock.withZone(zone));
    LocalDate firstDay = today.minusDays(DashboardResponse.SALES_DAYS - 1L);
    Instant since = firstDay.atStartOfDay(zone).toInstant();
    return new DashboardResponse(
      products.count(),
      orders.count(),
      orders.countByStatus(OrderStatus.PENDING),
      orders.countByIssueReportedAtIsNotNullAndIssueResolvedAtIsNull(),
      customPrints.count(),
      orders.sumTotalAmountExcludingStatus(OrderStatus.CANCELLED),
      orders.averageFeedbackRating(),
      orders.countByFeedbackRatingIsNotNull(),
      reviews.countByHiddenFalse(),
      salesByDay(firstDay, today, since),
      orderItems.bestSellersSince(since, OrderStatus.CANCELLED, PageRequest.of(0, TOP_PRODUCTS)).stream()
        .map(row -> new TopProduct((Long) row[0], (String) row[1], ((Number) row[2]).longValue(), (BigDecimal) row[3]))
        .toList(),
      orders.findTop5ByOrderByCreatedAtDesc().stream().map(OrderResponse::forAdmin).toList(),
      customPrints.findTop5ByOrderByCreatedAtDesc().stream().map(CustomPrintRequestResponse::from).toList());
  }

  /** Every day from firstDay to today, so the chart shows quiet days as zero rather than skipping them. */
  private List<DailySales> salesByDay(LocalDate firstDay, LocalDate today, Instant since) {
    Map<LocalDate, long[]> counts = new TreeMap<>();
    Map<LocalDate, BigDecimal> revenue = new TreeMap<>();
    for (Object[] row : orders.totalsSince(since, OrderStatus.CANCELLED)) {
      LocalDate day = ((Instant) row[0]).atZone(zone).toLocalDate();
      counts.computeIfAbsent(day, d -> new long[1])[0]++;
      revenue.merge(day, row[1] == null ? BigDecimal.ZERO : (BigDecimal) row[1], BigDecimal::add);
    }
    List<DailySales> days = new ArrayList<>();
    for (LocalDate day = firstDay; !day.isAfter(today); day = day.plusDays(1)) {
      long[] count = counts.get(day);
      days.add(new DailySales(day, count == null ? 0 : count[0], revenue.getOrDefault(day, BigDecimal.ZERO)));
    }
    return days;
  }
}
