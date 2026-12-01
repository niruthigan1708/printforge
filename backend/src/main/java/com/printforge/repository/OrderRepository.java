package com.printforge.repository;

import com.printforge.entity.Order;
import com.printforge.entity.OrderStatus;
import com.printforge.entity.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long> {
  Page<Order> findByCustomer(User customer, Pageable pageable);
  Optional<Order> findByIdAndCustomer(Long id, User customer);

  long countByStatus(OrderStatus status);

  /** Orders with a non-delivery report the studio has not resolved yet. */
  long countByIssueReportedAtIsNotNullAndIssueResolvedAtIsNull();
  Page<Order> findByIssueReportedAtIsNotNullAndIssueResolvedAtIsNull(Pageable pageable);
  Page<Order> findByStatus(OrderStatus status, Pageable pageable);

  /** Average of the customers' 1-5 order ratings; null when none has been given. */
  @Query("select avg(o.feedbackRating) from Order o where o.feedbackRating is not null")
  Double averageFeedbackRating();

  long countByFeedbackRatingIsNotNull();

  /** Whether this customer already has a live (not cancelled) order that used this code. */
  boolean existsByCustomerAndDiscountCodeAndStatusNot(User customer, com.printforge.entity.DiscountCode discountCode, OrderStatus status);

  /**
   * The customer's delivered orders that contain the product; whether each counts as received
   * (confirmed, or the window has passed) is decided in Java, see Order#countsAsReceived.
   */
  @Query("select distinct o from Order o join o.items i where o.customer = :customer and i.product.id = :productId and o.status = com.printforge.entity.OrderStatus.DELIVERED")
  List<Order> findDeliveredContaining(@Param("customer") User customer, @Param("productId") Long productId);

  /** Sum of order totals excluding one status (used for revenue, which ignores cancelled orders). */
  @Query("select coalesce(sum(o.totalAmount), 0) from Order o where o.status <> :excluded")
  BigDecimal sumTotalAmountExcludingStatus(@Param("excluded") OrderStatus excluded);

  List<Order> findTop5ByOrderByCreatedAtDesc();

  /** Placed-time and total of every order since a moment, except one status: rows of [createdAt, totalAmount]. */
  @Query("select o.createdAt, o.totalAmount from Order o where o.createdAt >= :since and o.status <> :excluded")
  List<Object[]> totalsSince(@Param("since") Instant since, @Param("excluded") OrderStatus excluded);

  /** Loads an order with a row-level write lock held until the transaction ends. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Order o where o.id = :id")
  Optional<Order> findByIdForUpdate(@Param("id") Long id);
}
