package com.printforge;

import tools.jackson.databind.JsonNode;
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
import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Saved products: per customer, idempotent, newest first, and archived products drop out of the list. */
@SpringBootTest @AutoConfigureMockMvc
class WishlistTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired CategoryRepository categories;
  @Autowired ProductRepository products;
  @Autowired TestTokens tokens;

  private String customer(String name) { return "Bearer " + tokens.tokenFor("wishlist-" + name + "@example.com", Role.CUSTOMER); }

  private Product product(String name) {
    Category category = categories.save(new Category("Wishlist Category " + System.nanoTime(), "desc"));
    Product product = new Product();
    product.setName(name);
    product.setDescription("desc");
    product.setPrice(new BigDecimal("500.00"));
    product.setStockQuantity(5);
    product.setMaterial("PLA");
    product.setColor("Blue");
    product.setCategory(category);
    return products.save(product);
  }

  private List<Long> ids(String token) throws Exception {
    JsonNode node = json.readTree(mvc.perform(get("/api/wishlist/ids").header("Authorization", token))
      .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    return node.valueStream().map(JsonNode::asLong).toList();
  }

  private List<String> names(String token) throws Exception {
    JsonNode node = json.readTree(mvc.perform(get("/api/wishlist").header("Authorization", token))
      .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    return node.valueStream().map(product -> product.get("name").asString()).toList();
  }

  @Test void savedProductsAreListedNewestFirstAndSavingIsIdempotent() throws Exception {
    String token = customer("order");
    Product vase = product("Saved Vase");
    Product hook = product("Saved Hook");

    mvc.perform(put("/api/wishlist/" + vase.getId()).header("Authorization", token)).andExpect(status().isNoContent());
    mvc.perform(put("/api/wishlist/" + hook.getId()).header("Authorization", token)).andExpect(status().isNoContent());
    mvc.perform(put("/api/wishlist/" + vase.getId()).header("Authorization", token)).andExpect(status().isNoContent()); // again: no change

    assertEquals(List.of(hook.getId(), vase.getId()), ids(token));
    assertEquals(List.of("Saved Hook", "Saved Vase"), names(token));

    mvc.perform(delete("/api/wishlist/" + hook.getId()).header("Authorization", token)).andExpect(status().isNoContent());
    mvc.perform(delete("/api/wishlist/" + hook.getId()).header("Authorization", token)).andExpect(status().isNoContent()); // again: still fine
    assertEquals(List.of(vase.getId()), ids(token));
  }

  @Test void eachCustomerHasTheirOwnList() throws Exception {
    Product lamp = product("Private Lamp");
    mvc.perform(put("/api/wishlist/" + lamp.getId()).header("Authorization", customer("a"))).andExpect(status().isNoContent());
    assertTrue(ids(customer("a")).contains(lamp.getId()));
    assertFalse(ids(customer("b")).contains(lamp.getId()));
  }

  @Test void archivedProductsLeaveTheListButStaySaved() throws Exception {
    String token = customer("archived");
    Product stand = product("Archived Stand");
    mvc.perform(put("/api/wishlist/" + stand.getId()).header("Authorization", token)).andExpect(status().isNoContent());

    stand.setActive(false);
    products.save(stand);
    assertFalse(names(token).contains("Archived Stand"));
    assertTrue(ids(token).contains(stand.getId()), "kept, so it comes back if the product is restored");

    // An archived or unknown product cannot be newly saved.
    mvc.perform(put("/api/wishlist/" + stand.getId()).header("Authorization", customer("other"))).andExpect(status().isNotFound());
    mvc.perform(put("/api/wishlist/999999").header("Authorization", token)).andExpect(status().isNotFound());
  }

  @Test void signingInIsRequired() throws Exception {
    mvc.perform(get("/api/wishlist")).andExpect(status().isUnauthorized());
    mvc.perform(put("/api/wishlist/1")).andExpect(status().is4xxClientError());
  }
}
