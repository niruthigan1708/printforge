package com.printforge.controller;

import com.printforge.dto.PhotoOrderRequest;
import com.printforge.dto.ProductPhotoResponse;
import com.printforge.service.ProductPhotoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.time.Duration;
import java.util.List;

/**
 * A product's extra gallery photos. Listing and viewing are public; adding, removing and
 * reordering are for the studio.
 */
@RestController @RequestMapping("/api/products/{productId}/photos") @RequiredArgsConstructor
public class ProductPhotoController {
  private final ProductPhotoService service;

  /** The gallery in order (404 for products that are not for sale). */
  @GetMapping public List<ProductPhotoResponse> list(@PathVariable Long productId) { return service.forShop(productId); }

  /** A photo's file never changes (a new photo gets a new id), so it can be cached for good. */
  @GetMapping("/{photoId}")
  public ResponseEntity<Resource> file(@PathVariable Long productId, @PathVariable Long photoId) {
    Resource resource = service.file(productId, photoId);
    return ResponseEntity.ok()
      .contentType(service.mediaTypeFor(resource))
      .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable())
      .body(resource);
  }

  /** The studio's list, which also works for archived products. */
  @GetMapping("/all") @PreAuthorize("hasRole('ADMIN')")
  public List<ProductPhotoResponse> all(@PathVariable Long productId) { return service.forAdmin(productId); }

  /** Adds a photo at the end (multipart: file, at most 5MB, JPG/PNG/WEBP/GIF). Returns the new gallery. */
  @PostMapping(consumes = "multipart/form-data") @PreAuthorize("hasRole('ADMIN')")
  public List<ProductPhotoResponse> add(@PathVariable Long productId, @RequestParam MultipartFile file) { return service.add(productId, file); }

  @DeleteMapping("/{photoId}") @PreAuthorize("hasRole('ADMIN')")
  public List<ProductPhotoResponse> remove(@PathVariable Long productId, @PathVariable Long photoId) { return service.remove(productId, photoId); }

  @PutMapping("/order") @PreAuthorize("hasRole('ADMIN')")
  public List<ProductPhotoResponse> reorder(@PathVariable Long productId, @Valid @RequestBody PhotoOrderRequest request) {
    return service.reorder(productId, request.ids());
  }
}
