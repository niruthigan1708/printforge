package com.printforge.repository;

import com.printforge.entity.User;
import com.printforge.entity.WishlistItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface WishlistItemRepository extends JpaRepository<WishlistItem, Long> {
  /** The customer's saved product ids, most recently saved first. */
  @Query("select w.product.id from WishlistItem w where w.customer = :customer order by w.createdAt desc, w.id desc")
  List<Long> productIdsFor(@Param("customer") User customer);

  boolean existsByCustomerAndProduct_Id(User customer, Long productId);

  long countByCustomer(User customer);

  @Modifying
  @Query("delete from WishlistItem w where w.customer = :customer and w.product.id = :productId")
  int deleteByCustomerAndProductId(@Param("customer") User customer, @Param("productId") Long productId);
}
