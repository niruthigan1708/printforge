package com.printforge.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.Instant;

/**
 * A customer's 1-5 star review of a product they received. One per customer per product; the
 * customer can edit or delete it. The studio can hide a review, which keeps it but leaves it out
 * of the shop and the product's rating.
 */
@Entity @Getter @Setter @NoArgsConstructor
@Table(name = "product_review", uniqueConstraints = @UniqueConstraint(name = "uk_product_review_product_customer", columnNames = {"product_id", "customer_id"}))
public class ProductReview {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  @ManyToOne(optional = false, fetch = FetchType.LAZY) private Product product;
  @ManyToOne(optional = false, fetch = FetchType.LAZY) private User customer;
  @Column(nullable = false) private int rating;
  @Column(length = 2000) private String comment;
  @Column(nullable = false) private boolean hidden;
  @Column(nullable = false) private Instant createdAt = Instant.now();
  @Column(nullable = false) private Instant updatedAt = Instant.now();
}
