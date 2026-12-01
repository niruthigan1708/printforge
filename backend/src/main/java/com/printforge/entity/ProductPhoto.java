package com.printforge.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import java.time.Instant;

/**
 * An extra gallery photo for a product, shown after the main photo in {@code sortOrder} order.
 * The file is stored as {@code <productId>-<id>.<extension>} and never replaced, so its URL can be
 * cached for good.
 */
@Entity @Getter @Setter @NoArgsConstructor
@Table(name = "product_photo")
public class ProductPhoto {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  @ManyToOne(optional = false, fetch = FetchType.LAZY) private Product product;
  @Column(nullable = false, length = 5) private String extension;
  @Column(nullable = false) private int sortOrder;
  @Column(nullable = false) private Instant createdAt = Instant.now();
}
