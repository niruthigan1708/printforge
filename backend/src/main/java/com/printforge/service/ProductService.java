package com.printforge.service;

import com.printforge.dto.ProductDeleteResponse;
import com.printforge.dto.PageResponse;
import com.printforge.dto.ProductRequest;
import com.printforge.dto.ProductResponse;
import com.printforge.dto.RatingSummary;
import com.printforge.entity.Category;
import com.printforge.entity.Product;
import com.printforge.repository.CategoryRepository;
import com.printforge.repository.OrderItemRepository;
import com.printforge.repository.ProductRepository;
import com.printforge.repository.ProductReviewRepository;
import java.util.HashMap;
import java.util.Map;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.List;

@Service @RequiredArgsConstructor
public class ProductService {
  private final ProductRepository products;
  private final CategoryRepository categories;
  private final ProductImageService productImages;
  private final OrderItemRepository orderItems;
  private final ProductReviewRepository reviews;

  public List<ProductResponse> find(String search, String category) {
    boolean hasSearch = search != null && !search.isBlank();
    boolean hasCategory = category != null && !category.isBlank();
    List<Product> result;
    if (hasSearch && hasCategory) result = products.findByActiveTrueAndNameContainingIgnoreCaseAndCategory_NameIgnoreCaseOrderByCreatedAtDesc(search.trim(), category.trim());
    else if (hasSearch) result = products.findByActiveTrueAndNameContainingIgnoreCaseOrderByCreatedAtDesc(search.trim());
    else if (hasCategory) result = products.findByActiveTrueAndCategory_NameIgnoreCaseOrderByCreatedAtDesc(category.trim());
    else result = products.findByActiveTrueOrderByCreatedAtDesc();
    return withRatings(result);
  }

  /** Shop views show each product's star rating; one grouped query covers the whole list. */
  private List<ProductResponse> withRatings(List<Product> list) {
    if (list.isEmpty()) return List.of();
    Map<Long, RatingSummary> ratings = new HashMap<>();
    for (Object[] row : reviews.ratingSummaries(list.stream().map(Product::getId).toList())) {
      ratings.put((Long) row[0], new RatingSummary(((Number) row[1]).doubleValue(), ((Number) row[2]).longValue()));
    }
    return list.stream().map(product -> ProductResponse.from(product, ratings.getOrDefault(product.getId(), RatingSummary.NONE))).toList();
  }

  private static final int MAX_IDS_PER_LOOKUP = 100;

  /** Active products among {@code ids}; missing or inactive ones are simply absent from the result. */
  public List<ProductResponse> findActiveByIds(List<Long> ids) {
    if (ids.size() > MAX_IDS_PER_LOOKUP) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "At most " + MAX_IDS_PER_LOOKUP + " product ids can be requested at once");
    return withRatings(products.findAllById(ids).stream().filter(Product::isActive).toList());
  }

  /** Public lookup: archived/inactive products are hidden, exactly as in the catalogue listing. */
  public ProductResponse findActiveById(Long id) {
    Product product = products.findById(id).filter(Product::isActive).orElseThrow(() -> new EntityNotFoundException("Product not found"));
    return withRatings(List.of(product)).get(0);
  }

  /** Admin lookup: includes inactive products so they can still be edited or reactivated. */
  public ProductResponse findById(Long id) { return ProductResponse.from(products.findById(id).orElseThrow(() -> new EntityNotFoundException("Product not found"))); }

  @Transactional(readOnly = true)
  public PageResponse<ProductResponse> findAllForAdmin(Pageable pageable) { return PageResponse.from(products.findAll(pageable), ProductResponse::from); }

  @Transactional
  public ProductResponse create(ProductRequest request) {
    Category category = categories.findById(request.categoryId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Category not found"));
    Product product = new Product();
    apply(product, request, category);
    product.setStockQuantity(request.stockQuantity());
    return ProductResponse.from(products.save(product));
  }

  @Transactional
  public ProductResponse update(Long id, ProductRequest request) {
    // Same row lock checkout takes, so an order cannot change the stock between the check below
    // and the save.
    Product product = products.findByIdForUpdate(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    Category category = categories.findById(request.categoryId()).orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Category not found"));
    // Another admin saved (or archived) this product after this editor loaded it: refuse rather
    // than silently overwrite their changes with the stale form.
    if (request.expectedEditVersion() != null && request.expectedEditVersion() != product.getEditVersion()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "This product was changed by someone else while you were editing. Reload it to see their changes, then save again.");
    }
    applyStock(product, request);
    apply(product, request, category);
    product.setEditVersion(product.getEditVersion() + 1);
    product.setUpdatedAt(Instant.now());
    return ProductResponse.from(product);
  }

  /**
   * Saving the edit form used to write back whatever stock number the form was opened with,
   * silently undoing any sales or cancellations that happened while it was open.
   */
  private void applyStock(Product product, ProductRequest request) {
    Integer expected = request.expectedStockQuantity();
    int current = product.getStockQuantity();
    if (expected == null) {                          // no baseline sent: explicit overwrite
      product.setStockQuantity(request.stockQuantity());
      return;
    }
    if (request.stockQuantity() == expected) return; // stock field untouched: keep the live value
    if (current != expected) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Stock changed from " + expected + " to " + current
        + " while you were editing (orders were placed or cancelled). Review the current stock and save again.");
    }
    product.setStockQuantity(request.stockQuantity());
  }

  /** Records that the product's photo changed, which bumps its image version. */
  @Transactional
  public ProductResponse markImageChanged(Long id) {
    Product product = products.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    product.setUpdatedAt(Instant.now());
    return ProductResponse.from(product);
  }

  @Transactional
  public ProductDeleteResponse delete(Long id) {
    Product product = products.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    if (orderItems.existsByProduct(product)) {
      // Order items reference the product, so a hard delete would violate the foreign key.
      // Archive it instead: hidden from the shop, kept for order history.
      product.setActive(false);
      // An open edit form would otherwise re-activate it on save.
      product.setEditVersion(product.getEditVersion() + 1);
      product.setUpdatedAt(Instant.now());
      return ProductDeleteResponse.archivedInstead();
    }
    products.delete(product);
    productImages.delete(id);
    // Gallery rows go with the product (ON DELETE CASCADE); their files go here.
    productImages.deleteExtras(id);
    return ProductDeleteResponse.deleted();
  }

  private void apply(Product product, ProductRequest request, Category category) {
    product.setName(request.name());
    product.setDescription(request.description());
    product.setPrice(request.price());
    product.setMaterial(request.material());
    product.setColor(request.color());
    product.setImageUrl(request.imageUrl());
    product.setCategory(category);
    product.setActive(request.active() == null || request.active());
  }
}
