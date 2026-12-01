package com.printforge;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.printforge.entity.Category;
import com.printforge.entity.Product;
import com.printforge.entity.Role;
import com.printforge.repository.CategoryRepository;
import com.printforge.repository.ProductRepository;
import com.printforge.support.TestFiles;
import com.printforge.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Extra gallery photos: adding, ordering, the limit, who may change them, and cleanup. */
@SpringBootTest @AutoConfigureMockMvc
class ProductPhotoTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired CategoryRepository categories;
  @Autowired ProductRepository products;
  @Autowired TestTokens tokens;

  private String admin() { return "Bearer " + tokens.tokenFor("photos-admin@example.com", Role.ADMIN); }
  private String customer() { return "Bearer " + tokens.tokenFor("photos-customer@example.com", Role.CUSTOMER); }

  private Product product() {
    Category category = categories.save(new Category("Photo Category " + System.nanoTime(), "desc"));
    Product product = new Product();
    product.setName("Gallery Planter");
    product.setDescription("desc");
    product.setPrice(new BigDecimal("900.00"));
    product.setStockQuantity(3);
    product.setMaterial("PETG");
    product.setColor("Green");
    product.setCategory(category);
    return products.save(product);
  }

  private ResultActions upload(Product product, String marker, String token) throws Exception {
    MockMultipartFile file = new MockMultipartFile("file", marker + ".png", "image/png", TestFiles.png(marker));
    return mvc.perform(multipart("/api/products/" + product.getId() + "/photos").file(file).header("Authorization", token));
  }

  private List<Long> ids(String body) throws Exception {
    return json.readTree(body).valueStream().map(node -> node.get("id").asLong()).toList();
  }

  private List<Long> gallery(Product product) throws Exception {
    return ids(mvc.perform(get("/api/products/" + product.getId() + "/photos")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  @Test void photosAreAddedInOrderServedForGoodAndCanBeReordered() throws Exception {
    Product planter = product();
    upload(planter, "front", admin()).andExpect(status().isOk());
    upload(planter, "side", admin()).andExpect(status().isOk());
    List<Long> added = ids(upload(planter, "back", admin()).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    assertEquals(3, added.size());
    assertEquals(added, gallery(planter));

    // Each file is the one uploaded, as a PNG, cacheable for good.
    String body = mvc.perform(get("/api/products/" + planter.getId() + "/photos/" + added.get(1)))
      .andExpect(status().isOk())
      .andExpect(content().contentType("image/png"))
      .andExpect(header().string("Cache-Control", containsString("immutable")))
      .andReturn().getResponse().getContentAsString();
    assertTrue(body.contains("side"));

    List<Long> reversed = List.of(added.get(2), added.get(1), added.get(0));
    mvc.perform(put("/api/products/" + planter.getId() + "/photos/order").header("Authorization", admin())
      .contentType("application/json").content(json.writeValueAsString(java.util.Map.of("ids", reversed)))).andExpect(status().isOk());
    assertEquals(reversed, gallery(planter));

    // A stale order (missing a photo) is refused rather than half-applied.
    mvc.perform(put("/api/products/" + planter.getId() + "/photos/order").header("Authorization", admin())
      .contentType("application/json").content(json.writeValueAsString(java.util.Map.of("ids", reversed.subList(0, 2))))).andExpect(status().isConflict());

    mvc.perform(delete("/api/products/" + planter.getId() + "/photos/" + added.get(1)).header("Authorization", admin())).andExpect(status().isOk());
    assertEquals(List.of(added.get(2), added.get(0)), gallery(planter));
    mvc.perform(get("/api/products/" + planter.getId() + "/photos/" + added.get(1))).andExpect(status().isNotFound());
  }

  @Test void aProductHasAtMostEightExtraPhotos() throws Exception {
    Product planter = product();
    for (int i = 0; i < 8; i++) upload(planter, "p" + i, admin()).andExpect(status().isOk());
    upload(planter, "p9", admin()).andExpect(status().isConflict());
    assertEquals(8, gallery(planter).size());
  }

  @Test void onlyRealImagesFromTheStudioAreAccepted() throws Exception {
    Product planter = product();
    upload(planter, "sneaky", customer()).andExpect(status().isForbidden());
    MockMultipartFile fake = new MockMultipartFile("file", "fake.png", "image/png", "not an image".getBytes());
    mvc.perform(multipart("/api/products/" + planter.getId() + "/photos").file(fake).header("Authorization", admin())).andExpect(status().isBadRequest());
    mvc.perform(delete("/api/products/" + planter.getId() + "/photos/1").header("Authorization", customer())).andExpect(status().isForbidden());
    assertEquals(List.of(), gallery(planter));
  }

  @Test void archivedProductsHideTheirGalleryButKeepTheFiles() throws Exception {
    Product planter = product();
    long photo = ids(upload(planter, "kept", admin()).andReturn().getResponse().getContentAsString()).get(0);
    planter.setActive(false);
    products.save(planter);
    mvc.perform(get("/api/products/" + planter.getId() + "/photos")).andExpect(status().isNotFound());
    mvc.perform(get("/api/products/" + planter.getId() + "/photos/all").header("Authorization", admin())).andExpect(status().isOk());
    mvc.perform(get("/api/products/" + planter.getId() + "/photos/" + photo)).andExpect(status().isOk());
  }

  @Test void deletingAProductDeletesItsPhotoFiles() throws Exception {
    Product planter = product();
    long photo = ids(upload(planter, "gone", admin()).andReturn().getResponse().getContentAsString()).get(0);
    Path file = Path.of("target/test-uploads/products").toAbsolutePath().resolve(planter.getId() + "-" + photo + ".png");
    assertTrue(Files.exists(file));
    mvc.perform(delete("/api/products/" + planter.getId()).header("Authorization", admin())).andExpect(status().is2xxSuccessful());
    assertFalse(Files.exists(file));
  }
}
