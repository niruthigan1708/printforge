package com.printforge.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.Instant;

/** A product a customer saved for later. One per customer per product. */
@Entity @Getter @Setter @NoArgsConstructor
@Table(name = "wishlist_item", uniqueConstraints = @UniqueConstraint(name = "uk_wishlist_item_customer_product", columnNames = {"customer_id", "product_id"}))
public class WishlistItem {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  @ManyToOne(optional = false, fetch = FetchType.LAZY) private User customer;
  @ManyToOne(optional = false, fetch = FetchType.LAZY) private Product product;
  @Column(nullable = false) private Instant createdAt = Instant.now();
}
