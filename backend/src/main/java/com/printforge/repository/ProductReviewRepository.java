package com.printforge.repository;

import com.printforge.entity.Product;
import com.printforge.entity.ProductReview;
import com.printforge.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ProductReviewRepository extends JpaRepository<ProductReview, Long> {
  /** A product's visible reviews, with their authors loaded for the display name. */
  @EntityGraph(attributePaths = "customer")
  Page<ProductReview> findByProductAndHiddenFalse(Product product, Pageable pageable);

  Optional<ProductReview> findByProductAndCustomer(Product product, User customer);

  /** Every review for moderation, with product and author loaded. */
  @EntityGraph(attributePaths = {"customer", "product"})
  Page<ProductReview> findAllBy(Pageable pageable);

  /** Rows of [productId, average rating, number of reviews] over visible reviews, one per product that has any. */
  @Query("select r.product.id, avg(r.rating), count(r) from ProductReview r where r.hidden = false and r.product.id in :ids group by r.product.id")
  List<Object[]> ratingSummaries(@Param("ids") Collection<Long> ids);

  long countByHiddenFalse();
}
