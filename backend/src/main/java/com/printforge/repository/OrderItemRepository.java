package com.printforge.repository;

import com.printforge.entity.OrderItem;
import com.printforge.entity.OrderStatus;
import com.printforge.entity.Product;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.List;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {
  boolean existsByProduct(Product product);

  /**
   * Best sellers since a moment, by units: rows of [productId, current product name, units, value].
   * Grouped by product (not the name saved on the order line), so a renamed product counts once.
   */
  @Query("select p.id, p.name, sum(i.quantity), sum(i.subtotal) from OrderItem i join i.product p join i.order o"
    + " where o.createdAt >= :since and o.status <> :excluded group by p.id, p.name order by sum(i.quantity) desc, sum(i.subtotal) desc")
  List<Object[]> bestSellersSince(@Param("since") Instant since, @Param("excluded") OrderStatus excluded, Pageable pageable);
}
