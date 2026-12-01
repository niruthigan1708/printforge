package com.printforge.service;

import com.printforge.dto.ProductPhotoResponse;
import com.printforge.entity.Product;
import com.printforge.entity.ProductPhoto;
import com.printforge.repository.ProductPhotoRepository;
import com.printforge.repository.ProductRepository;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.util.HashSet;
import java.util.List;

/**
 * A product's extra gallery photos (the main photo is handled by {@link ProductImageService} alone).
 * At most {@link #MAX_PHOTOS} per product. The product row is locked while photos are added,
 * removed or reordered, so two admins working at once cannot go over the limit or mix up the order.
 */
@Service
public class ProductPhotoService {
  public static final int MAX_PHOTOS = 8;

  private final ProductPhotoRepository photos;
  private final ProductRepository products;
  private final ProductImageService files;

  public ProductPhotoService(ProductPhotoRepository photos, ProductRepository products, ProductImageService files) {
    this.photos = photos;
    this.products = products;
    this.files = files;
  }

  /** The shop's view: only for products that are for sale. */
  @Transactional(readOnly = true)
  public List<ProductPhotoResponse> forShop(Long productId) {
    products.findById(productId).filter(Product::isActive)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    return list(productId);
  }

  /** The studio's view, archived products included. */
  @Transactional(readOnly = true)
  public List<ProductPhotoResponse> forAdmin(Long productId) {
    products.findById(productId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    return list(productId);
  }

  private List<ProductPhotoResponse> list(Long productId) {
    return photos.findByProduct_IdOrderBySortOrderAscIdAsc(productId).stream().map(ProductPhotoResponse::from).toList();
  }

  /**
   * A photo's file. Served for archived products too, like the main photo, so carts and past
   * orders keep their pictures.
   */
  @Transactional(readOnly = true)
  public Resource file(Long productId, Long photoId) {
    ProductPhoto photo = photos.findByIdAndProduct_Id(photoId, productId)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found"));
    return files.findExtra(productId, photoId, photo.getExtension())
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found"));
  }

  public org.springframework.http.MediaType mediaTypeFor(Resource resource) { return files.mediaTypeFor(resource); }

  /** Adds a photo at the end of the gallery. */
  @Transactional
  public List<ProductPhotoResponse> add(Long productId, MultipartFile file) {
    String extension = files.validatedExtension(file);
    Product product = lockedProduct(productId);
    List<ProductPhoto> current = photos.findByProduct_IdOrderBySortOrderAscIdAsc(productId);
    if (current.size() >= MAX_PHOTOS) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "A product can have at most " + MAX_PHOTOS + " extra photos. Remove one first.");
    }
    ProductPhoto photo = new ProductPhoto();
    photo.setProduct(product);
    photo.setExtension(extension);
    photo.setSortOrder(current.isEmpty() ? 0 : current.get(current.size() - 1).getSortOrder() + 1);
    photo = photos.saveAndFlush(photo);
    // If writing the file fails, the exception rolls the row back too.
    files.storeExtra(productId, photo.getId(), extension, file);
    // If the transaction fails after this point instead, take the file away again.
    Long photoId = photo.getId();
    afterRollback(() -> files.deleteExtra(productId, photoId, extension));
    return list(productId);
  }

  @Transactional
  public List<ProductPhotoResponse> remove(Long productId, Long photoId) {
    lockedProduct(productId);
    ProductPhoto photo = photos.findByIdAndProduct_Id(photoId, productId)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found"));
    photos.delete(photo);
    photos.flush();
    // The file goes only once the row is really gone.
    String extension = photo.getExtension();
    afterCommit(() -> files.deleteExtra(productId, photoId, extension));
    return list(productId);
  }

  /** Puts the gallery in the given order. The ids must be exactly the product's current photos. */
  @Transactional
  public List<ProductPhotoResponse> reorder(Long productId, List<Long> ids) {
    lockedProduct(productId);
    List<ProductPhoto> current = photos.findByProduct_IdOrderBySortOrderAscIdAsc(productId);
    var currentIds = new HashSet<Long>();
    current.forEach(photo -> currentIds.add(photo.getId()));
    if (ids.size() != current.size() || !currentIds.equals(new HashSet<>(ids))) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "The photos changed while you were arranging them. Please reload and try again.");
    }
    for (ProductPhoto photo : current) photo.setSortOrder(ids.indexOf(photo.getId()));
    photos.flush();
    return list(productId);
  }

  private Product lockedProduct(Long productId) {
    return products.findByIdForUpdate(productId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
  }

  private static void afterCommit(Runnable action) {
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCommit() { action.run(); }
    });
  }

  private static void afterRollback(Runnable action) {
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCompletion(int status) { if (status == STATUS_ROLLED_BACK) action.run(); }
    });
  }
}
