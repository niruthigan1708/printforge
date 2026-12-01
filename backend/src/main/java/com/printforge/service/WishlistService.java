package com.printforge.service;

import com.printforge.dto.ProductResponse;
import com.printforge.entity.Product;
import com.printforge.entity.User;
import com.printforge.entity.WishlistItem;
import com.printforge.repository.ProductRepository;
import com.printforge.repository.UserRepository;
import com.printforge.repository.WishlistItemRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * A customer's saved products, kept on the account so they follow the customer between devices.
 * Saving and removing are idempotent. Products the studio archives stay saved but are left out of
 * the list until they come back.
 */
@Service
public class WishlistService {
  /** Enough for any real customer; stops the table being filled through the API. */
  static final int MAX_ITEMS = 200;

  private final WishlistItemRepository wishlist;
  private final UserRepository users;
  private final ProductRepository products;
  private final ProductService productService;

  public WishlistService(WishlistItemRepository wishlist, UserRepository users, ProductRepository products, ProductService productService) {
    this.wishlist = wishlist;
    this.users = users;
    this.products = products;
    this.productService = productService;
  }

  private User customer(String email) {
    return users.findByEmailIgnoreCase(email).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
  }

  /** Every saved product id, for filling in the hearts across the shop (archived ones included). */
  @Transactional(readOnly = true)
  public List<Long> ids(String email) { return wishlist.productIdsFor(customer(email)); }

  /** The saved products that are still for sale, most recently saved first, with their ratings. */
  @Transactional(readOnly = true)
  public List<ProductResponse> products(String email) {
    List<Long> ids = wishlist.productIdsFor(customer(email));
    Map<Long, Integer> position = new HashMap<>();
    for (int i = 0; i < ids.size(); i++) position.put(ids.get(i), i);
    return productService.findActiveByIds(ids).stream()
      .sorted(Comparator.comparing(product -> position.get(product.id())))
      .toList();
  }

  /**
   * Saves a product. Saving one that is already saved does nothing. The customer's row is locked
   * first, so two saves at the same moment (two tabs) are applied one after the other and neither
   * fails on the unique constraint.
   */
  @Transactional
  public void add(String email, Long productId) {
    User customer = users.findByEmailIgnoreCaseForUpdate(email)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    if (wishlist.existsByCustomerAndProduct_Id(customer, productId)) return;
    Product product = products.findById(productId)
      .filter(Product::isActive)
      .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    if (wishlist.countByCustomer(customer) >= MAX_ITEMS) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Your saved list is full (" + MAX_ITEMS + " items). Remove some to save more.");
    }
    WishlistItem item = new WishlistItem();
    item.setCustomer(customer);
    item.setProduct(product);
    wishlist.save(item);
  }

  @Transactional
  public void remove(String email, Long productId) {
    wishlist.deleteByCustomerAndProductId(customer(email), productId);
  }
}
