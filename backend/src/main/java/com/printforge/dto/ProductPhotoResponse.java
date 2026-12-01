package com.printforge.dto;

import com.printforge.entity.ProductPhoto;
import java.time.Instant;

/** One extra gallery photo; its file is served at /api/products/{productId}/photos/{id}. */
public record ProductPhotoResponse(Long id, Instant createdAt) {
  public static ProductPhotoResponse from(ProductPhoto photo) { return new ProductPhotoResponse(photo.getId(), photo.getCreatedAt()); }
}
