package com.printforge;

import tools.jackson.databind.ObjectMapper;
import com.printforge.entity.Category;
import com.printforge.entity.Product;
import com.printforge.entity.Role;
import com.printforge.repository.CategoryRepository;
import com.printforge.repository.ProductRepository;
import com.printforge.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Only customers who received a product can review it, once (editable); reviews feed the
 * product's star rating, and the studio can hide them.
 */
@SpringBootTest @AutoConfigureMockMvc
class ProductReviewTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired CategoryRepository categories;
  @Autowired ProductRepository products;
  @Autowired TestTokens tokens;

  private static String bearer(String token) { return "Bearer " + token; }
  private String admin() { return bearer(tokens.tokenFor("review-admin@example.com", Role.ADMIN)); }
  private String customer(String name) { return bearer(tokens.tokenFor(name + "@example.com", Role.CUSTOMER)); }

  private long product() {
    Category category = categories.save(new Category("Review Category " + System.nanoTime(), "desc"));
    Product product = new Product();
    product.setName("Review Lamp");
    product.setDescription("desc");
    product.setPrice(new BigDecimal("100.00"));
    product.setStockQuantity(50);
    product.setMaterial("PLA");
    product.setColor("White");
    product.setCategory(category);
    return products.save(product).getId();
  }

  /** Places an order for the product and takes it as far as {@code stage}: "placed", "delivered" or "received". */
  private long order(String customer, long productId, String stage) throws Exception {
    var body = Map.of("items", List.of(Map.of("productId", productId, "quantity", 1)),
      "shippingName", "Jane", "shippingPhone", "0771234567", "shippingAddress", "1 Road", "shippingCity", "Colombo", "shippingPostalCode", "00300");
    long id = json.readTree(mvc.perform(post("/api/orders").header("Authorization", customer).contentType("application/json").content(json.writeValueAsString(body)))
      .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("id").asLong();
    if (stage.equals("placed")) return id;
    mvc.perform(put("/api/admin/orders/" + id + "/status").header("Authorization", admin()).contentType("application/json")
      .content("{\"status\":\"SHIPPED\",\"trackingNumber\":\"LK1\"}")).andExpect(status().isOk());
    mvc.perform(put("/api/admin/orders/" + id + "/status").header("Authorization", admin()).contentType("application/json")
      .content("{\"status\":\"DELIVERED\"}")).andExpect(status().isOk());
    if (stage.equals("delivered")) return id;
    mvc.perform(put("/api/orders/" + id + "/received").header("Authorization", customer)).andExpect(status().isOk());
    return id;
  }

  private ResultActions review(String customer, long productId, String body) throws Exception {
    return mvc.perform(put("/api/products/" + productId + "/reviews/mine").header("Authorization", customer).contentType("application/json").content(body));
  }

  @Test void onlyCustomersWhoReceivedTheProductCanReviewIt() throws Exception {
    long product = product();
    String buyer = customer("review-buyer-" + System.nanoTime());

    // Anonymous visitors and customers without a received order cannot review.
    mvc.perform(get("/api/products/" + product + "/reviews/mine")).andExpect(status().isOk())
      .andExpect(jsonPath("$.canReview").value(false)).andExpect(jsonPath("$.review").value(nullValue()));
    mvc.perform(put("/api/products/" + product + "/reviews/mine").contentType("application/json").content("{\"rating\":5}"))
      .andExpect(status().is4xxClientError());
    review(buyer, product, "{\"rating\":5}").andExpect(status().isForbidden());

    order(buyer, product, "placed");
    review(buyer, product, "{\"rating\":5}").andExpect(status().isForbidden());
    order(buyer, product, "delivered");
    review(buyer, product, "{\"rating\":5}").andExpect(status().isForbidden())
      .andExpect(jsonPath("$.message", containsString("confirm receipt")));

    order(buyer, product, "received");
    mvc.perform(get("/api/products/" + product + "/reviews/mine").header("Authorization", buyer))
      .andExpect(jsonPath("$.canReview").value(true));
    review(buyer, product, "{\"rating\":0}").andExpect(status().isBadRequest());
    review(buyer, product, "{\"rating\":6}").andExpect(status().isBadRequest());
    review(buyer, product, "{\"rating\":4,\"comment\":\"" + "x".repeat(2001) + "\"}").andExpect(status().isBadRequest());
    review(buyer, product, "{\"rating\":4,\"comment\":\" Sturdy and bright \"}").andExpect(status().isOk())
      .andExpect(jsonPath("$.rating").value(4))
      .andExpect(jsonPath("$.comment").value("Sturdy and bright"));
  }

  @Test void reviewsFeedTheRatingAndCanBeEditedOrDeleted() throws Exception {
    long product = product();
    String first = customer("review-first-" + System.nanoTime());
    String second = customer("review-second-" + System.nanoTime());
    order(first, product, "received");
    order(second, product, "received");

    review(first, product, "{\"rating\":5,\"comment\":\"Great\"}").andExpect(status().isOk());
    review(second, product, "{\"rating\":2}").andExpect(status().isOk());
    mvc.perform(get("/api/products/" + product)).andExpect(jsonPath("$.averageRating").value(3.5)).andExpect(jsonPath("$.reviewCount").value(2));
    mvc.perform(get("/api/products?ids=" + product)).andExpect(jsonPath("$[0].reviewCount").value(2));

    // Editing replaces the review instead of adding a second one.
    review(second, product, "{\"rating\":4}").andExpect(status().isOk());
    mvc.perform(get("/api/products/" + product)).andExpect(jsonPath("$.averageRating").value(4.5)).andExpect(jsonPath("$.reviewCount").value(2));
    mvc.perform(get("/api/products/" + product + "/reviews")).andExpect(status().isOk())
      .andExpect(jsonPath("$.totalElements").value(2))
      .andExpect(jsonPath("$.content[0].rating").value(4))
      .andExpect(jsonPath("$.content[0].authorEmail").value(nullValue()));

    mvc.perform(delete("/api/products/" + product + "/reviews/mine").header("Authorization", second)).andExpect(status().isNoContent());
    mvc.perform(get("/api/products/" + product)).andExpect(jsonPath("$.averageRating").value(5.0)).andExpect(jsonPath("$.reviewCount").value(1));
    mvc.perform(get("/api/products/" + product + "/reviews/mine").header("Authorization", second))
      .andExpect(jsonPath("$.review").value(nullValue())).andExpect(jsonPath("$.canReview").value(true));
  }

  @Test void aProductWithoutReviewsHasNoRating() throws Exception {
    long product = product();
    mvc.perform(get("/api/products/" + product)).andExpect(jsonPath("$.averageRating").value(nullValue())).andExpect(jsonPath("$.reviewCount").value(0));
  }

  @Test void theStudioCanHideAndRestoreReviews() throws Exception {
    long product = product();
    String buyer = customer("review-hidden-" + System.nanoTime());
    order(buyer, product, "received");
    long reviewId = json.readTree(review(buyer, product, "{\"rating\":1,\"comment\":\"Rude words\"}").andExpect(status().isOk())
      .andReturn().getResponse().getContentAsString()).get("id").asLong();

    mvc.perform(get("/api/admin/reviews?size=100").header("Authorization", admin())).andExpect(status().isOk())
      .andExpect(jsonPath("$.content[?(@.id == " + reviewId + ")].productName").value(hasItem("Review Lamp")));
    mvc.perform(get("/api/admin/reviews").header("Authorization", buyer)).andExpect(status().isForbidden());
    mvc.perform(put("/api/admin/reviews/" + reviewId + "/visibility").header("Authorization", buyer).contentType("application/json")
      .content("{\"hidden\":true}")).andExpect(status().isForbidden());

    mvc.perform(put("/api/admin/reviews/" + reviewId + "/visibility").header("Authorization", admin()).contentType("application/json")
      .content("{\"hidden\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.hidden").value(true));
    mvc.perform(get("/api/products/" + product)).andExpect(jsonPath("$.reviewCount").value(0));
    mvc.perform(get("/api/products/" + product + "/reviews")).andExpect(jsonPath("$.totalElements").value(0));
    // The author still sees it, marked hidden.
    mvc.perform(get("/api/products/" + product + "/reviews/mine").header("Authorization", buyer)).andExpect(jsonPath("$.review.hidden").value(true));

    mvc.perform(put("/api/admin/reviews/" + reviewId + "/visibility").header("Authorization", admin()).contentType("application/json")
      .content("{\"hidden\":false}")).andExpect(status().isOk());
    mvc.perform(get("/api/products/" + product)).andExpect(jsonPath("$.reviewCount").value(1));
  }

}
