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
import org.springframework.test.web.servlet.ResultActions;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Discount codes: how much they take off, every limit, and that cancelling gives a use back. */
@SpringBootTest @AutoConfigureMockMvc
class DiscountCodeTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired CategoryRepository categories;
  @Autowired ProductRepository products;
  @Autowired TestTokens tokens;

  private String admin() { return "Bearer " + tokens.tokenFor("discount-admin@example.com", Role.ADMIN); }
  private String customer(String name) { return "Bearer " + tokens.tokenFor("discount-" + name + "@example.com", Role.CUSTOMER); }

  private static int counter = 0;
  private static String uniqueCode(String prefix) { return prefix + System.nanoTime() % 1_000_000 + (counter++); }

  /** A product priced so the subtotal is easy to reason about. */
  private Product product(String price) {
    Category category = categories.save(new Category("Discount Category " + System.nanoTime(), "desc"));
    Product product = new Product();
    product.setName("Discount Lamp");
    product.setDescription("desc");
    product.setPrice(new BigDecimal(price));
    product.setStockQuantity(100);
    product.setMaterial("PLA");
    product.setColor("White");
    product.setCategory(category);
    return products.save(product);
  }

  private ResultActions create(Map<String, Object> fields) throws Exception {
    return mvc.perform(post("/api/admin/discount-codes").header("Authorization", admin()).contentType("application/json").content(json.writeValueAsString(fields)));
  }

  private String createCode(String type, String value, Map<String, Object> extra) throws Exception {
    Map<String, Object> fields = new HashMap<>(Map.of("code", uniqueCode("save"), "type", type, "value", value, "oncePerCustomer", false));
    fields.putAll(extra);
    JsonNode created = json.readTree(create(fields).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    return created.get("code").asString();
  }

  private ResultActions order(String token, Product product, int quantity, String code, BigDecimal expectedTotal) throws Exception {
    Map<String, Object> body = new HashMap<>(Map.of("items", List.of(Map.of("productId", product.getId(), "quantity", quantity)),
      "shippingName", "Jane", "shippingPhone", "0771234567", "shippingAddress", "1 Road", "shippingCity", "Colombo", "shippingPostalCode", "00300"));
    if (code != null) body.put("discountCode", code);
    if (expectedTotal != null) body.put("expectedTotal", expectedTotal);
    return mvc.perform(post("/api/orders").header("Authorization", token).contentType("application/json").content(json.writeValueAsString(body)));
  }

  private JsonNode placed(String token, Product product, int quantity, String code) throws Exception {
    return json.readTree(order(token, product, quantity, code, null).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  private ResultActions check(String token, String code, String subtotal) throws Exception {
    return mvc.perform(post("/api/discount-codes/check").header("Authorization", token).contentType("application/json")
      .content(json.writeValueAsString(Map.of("code", code, "subtotal", subtotal))));
  }

  private static void assertMoney(String expected, JsonNode actual) {
    assertEquals(0, new BigDecimal(expected).compareTo(actual.decimalValue()), "expected " + expected + " but was " + actual);
  }

  @Test void aPercentageComesOffTheItemsButNotTheDelivery() throws Exception {
    Product lamp = product("1000.00");
    String code = createCode("PERCENT", "10", Map.of());

    check(customer("percent"), code.toLowerCase(), "2000.00")
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.code").value(code))
      .andExpect(jsonPath("$.description").value("10% off your items"))
      .andExpect(jsonPath("$.discountAmount").value(200.0));

    // 2 x 1000 = 2000, minus 10% = 1800, plus 350 delivery (decided on the full 2000).
    JsonNode order = placed(customer("percent"), lamp, 2, " " + code.toLowerCase() + " ");
    assertMoney("2000.00", order.get("subtotal"));
    assertMoney("200.00", order.get("discountAmount"));
    assertMoney("350.00", order.get("deliveryFee"));
    assertMoney("2150.00", order.get("totalAmount"));
    assertEquals(code, order.get("discountCode").asString());
  }

  @Test void aFixedAmountIsCappedAtTheItemSubtotal() throws Exception {
    Product cheap = product("300.00");
    String code = createCode("AMOUNT", "500", Map.of());
    JsonNode order = placed(customer("amount"), cheap, 1, code);
    assertMoney("300.00", order.get("discountAmount"));
    assertMoney("350.00", order.get("totalAmount")); // items free, delivery still charged
  }

  @Test void theTotalShownMustIncludeTheDiscount() throws Exception {
    Product lamp = product("1000.00");
    String code = createCode("AMOUNT", "100", Map.of());
    order(customer("expected"), lamp, 1, code, new BigDecimal("1350.00")).andExpect(status().isConflict());
    order(customer("expected"), lamp, 1, code, new BigDecimal("1250.00")).andExpect(status().isOk());
  }

  @Test void limitsAreEnforcedAndCancellingGivesTheUseBack() throws Exception {
    Product lamp = product("1000.00");

    String minimum = createCode("PERCENT", "5", Map.of("minSubtotal", "3000"));
    order(customer("limits"), lamp, 2, minimum, null).andExpect(status().isBadRequest())
      .andExpect(jsonPath("$.message", containsString("at least Rs. 3,000.00")));
    placed(customer("limits"), lamp, 3, minimum);

    String once = createCode("AMOUNT", "50", Map.of("oncePerCustomer", true));
    long first = placed(customer("once"), lamp, 1, once).get("id").asLong();
    order(customer("once"), lamp, 1, once, null).andExpect(status().isBadRequest())
      .andExpect(jsonPath("$.message").value("You have already used this discount code."));
    mvc.perform(put("/api/orders/" + first + "/cancel").header("Authorization", customer("once"))).andExpect(status().isOk());
    placed(customer("once"), lamp, 1, once); // the cancelled order no longer counts

    String single = createCode("AMOUNT", "50", Map.of("maxUses", 1));
    long taken = placed(customer("single-a"), lamp, 1, single).get("id").asLong();
    order(customer("single-b"), lamp, 1, single, null).andExpect(status().isBadRequest())
      .andExpect(jsonPath("$.message").value("This discount code has been fully used."));
    // The studio cancels the order that used it: the use comes back.
    mvc.perform(put("/api/admin/orders/" + taken + "/status").header("Authorization", admin()).contentType("application/json")
      .content("{\"status\":\"CANCELLED\"}")).andExpect(status().isOk());
    placed(customer("single-b"), lamp, 1, single);
  }

  @Test void unknownSwitchedOffAndExpiredCodesAreRefused() throws Exception {
    Product lamp = product("1000.00");
    check(customer("refused"), "NO-SUCH-CODE", "1000").andExpect(status().isBadRequest())
      .andExpect(jsonPath("$.message").value("This discount code is not valid."));
    order(customer("refused"), lamp, 1, "NO-SUCH-CODE", null).andExpect(status().isBadRequest());

    String code = createCode("PERCENT", "20", Map.of());
    String list = mvc.perform(get("/api/admin/discount-codes?size=100").header("Authorization", admin())).andReturn().getResponse().getContentAsString();
    long id = json.readTree(list).get("content").valueStream().filter(node -> node.get("code").asString().equals(code)).findFirst().orElseThrow().get("id").asLong();
    mvc.perform(put("/api/admin/discount-codes/" + id + "/active").header("Authorization", admin()).contentType("application/json")
      .content("{\"active\":false}")).andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
    check(customer("refused"), code, "1000").andExpect(status().isBadRequest())
      .andExpect(jsonPath("$.message").value("This discount code is not valid."));

    // Valid through its last day; a code that ended yesterday can't even be created.
    LocalDate today = LocalDate.now(ZoneId.of("Asia/Colombo"));
    String lastDay = createCode("PERCENT", "20", Map.of("expiresOn", today.toString()));
    check(customer("refused"), lastDay, "1000").andExpect(status().isOk());
    create(Map.of("code", uniqueCode("old"), "type", "PERCENT", "value", "20", "expiresOn", today.minusDays(1).toString()))
      .andExpect(status().isBadRequest());
  }

  @Test void theStudioCannotCreateBrokenOrDuplicateCodes() throws Exception {
    String code = createCode("PERCENT", "10", Map.of());
    create(Map.of("code", code.toLowerCase(), "type", "AMOUNT", "value", "10")).andExpect(status().isConflict());
    create(Map.of("code", uniqueCode("big"), "type", "PERCENT", "value", "150")).andExpect(status().isBadRequest());
    create(Map.of("code", "a b", "type", "PERCENT", "value", "10")).andExpect(status().isBadRequest());
    create(Map.of("code", uniqueCode("zero"), "type", "AMOUNT", "value", "0")).andExpect(status().isBadRequest());

    mvc.perform(post("/api/admin/discount-codes").header("Authorization", customer("sneaky")).contentType("application/json")
      .content("{\"code\":\"FREE100\",\"type\":\"PERCENT\",\"value\":100}")).andExpect(status().isForbidden());
  }

  @Test void codeGuessingIsRateLimited() throws Exception {
    String token = customer("guesser");
    for (int i = 0; i < 20; i++) check(token, "GUESS" + i, "1000").andExpect(status().isBadRequest());
    check(token, "GUESS-MORE", "1000").andExpect(status().isTooManyRequests());
  }
}
