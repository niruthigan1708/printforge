package com.printforge;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.printforge.entity.Category;
import com.printforge.entity.Order;
import com.printforge.entity.Product;
import com.printforge.entity.Role;
import com.printforge.repository.CategoryRepository;
import com.printforge.repository.OrderRepository;
import com.printforge.repository.ProductRepository;
import com.printforge.service.OrderNotification;
import com.printforge.support.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.event.EventListener;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.hamcrest.MatcherAssert.assertThat;
import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * What happens after delivery: re-sending a parcel that never arrived, the customer's time to
 * respond after a late resolution, rating the order, the admin "problems" filter, and the
 * customer emails sent along the way.
 */
@SpringBootTest @AutoConfigureMockMvc @Import(OrderAftercareTest.Notifications.class)
class OrderAftercareTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired CategoryRepository categories;
  @Autowired ProductRepository products;
  @Autowired OrderRepository orders;
  @Autowired TestTokens tokens;
  @Autowired Notifications notifications;

  /** Records every customer notification, to check what would be emailed. */
  @TestConfiguration
  static class Notifications {
    final List<OrderNotification> sent = new CopyOnWriteArrayList<>();
    @EventListener void on(OrderNotification notification) { sent.add(notification); }
    List<OrderNotification.Kind> kindsFor(long orderId) { return sent.stream().filter(n -> n.orderId() == orderId).map(OrderNotification::kind).toList(); }
  }

  private String admin() { return "Bearer " + tokens.tokenFor("aftercare-admin@example.com", Role.ADMIN); }
  private String customer() { return "Bearer " + tokens.tokenFor("aftercare-customer@example.com", Role.CUSTOMER); }

  private long placeOrder() throws Exception {
    Category category = categories.save(new Category("Aftercare Category " + System.nanoTime(), "desc"));
    Product product = new Product();
    product.setName("Aftercare Vase");
    product.setDescription("desc");
    product.setPrice(new BigDecimal("100.00"));
    product.setStockQuantity(10);
    product.setMaterial("PLA");
    product.setColor("Black");
    product.setCategory(category);
    product = products.save(product);
    var body = Map.of("items", List.of(Map.of("productId", product.getId(), "quantity", 1)),
      "shippingName", "Jane", "shippingPhone", "0771234567", "shippingAddress", "1 Road", "shippingCity", "Colombo", "shippingPostalCode", "00300");
    String response = mvc.perform(post("/api/orders").header("Authorization", customer()).contentType("application/json").content(json.writeValueAsString(body)))
      .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    return json.readTree(response).get("id").asLong();
  }

  private ResultActions setStatus(long order, String status, String trackingNumber) throws Exception {
    Map<String, Object> body = new HashMap<>();
    body.put("status", status);
    if (trackingNumber != null) body.put("trackingNumber", trackingNumber);
    return mvc.perform(put("/api/admin/orders/" + order + "/status").header("Authorization", admin()).contentType("application/json").content(json.writeValueAsString(body)));
  }

  private long deliveredOrder() throws Exception {
    long order = placeOrder();
    setStatus(order, "SHIPPED", "LK111").andExpect(status().isOk());
    setStatus(order, "DELIVERED", null).andExpect(status().isOk());
    return order;
  }

  private long reportedOrder() throws Exception {
    long order = deliveredOrder();
    customerPut(order, "not-received", "{\"note\":\"Nothing came\"}").andExpect(status().isOk());
    return order;
  }

  private ResultActions customerPut(long order, String action, String body) throws Exception {
    var request = put("/api/orders/" + order + "/" + action).header("Authorization", customer());
    if (body != null) request = request.contentType("application/json").content(body);
    return mvc.perform(request);
  }

  private ResultActions reship(long order, String body) throws Exception {
    return mvc.perform(put("/api/admin/orders/" + order + "/reship").header("Authorization", admin()).contentType("application/json").content(body));
  }

  private JsonNode customerView(long order) throws Exception {
    return json.readTree(mvc.perform(get("/api/orders/" + order).header("Authorization", customer()))
      .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
  }

  // ---- re-shipping ----------------------------------------------------------------------------

  @Test void aReportedOrderCanBeSentAgainWithANewTrackingNumber() throws Exception {
    long order = reportedOrder();
    assertTrue(json.readTree(mvc.perform(get("/api/admin/orders/" + order).header("Authorization", admin()))
      .andReturn().getResponse().getContentAsString()).get("canReship").asBoolean());

    reship(order, "{\"trackingNumber\":\" LK222 \",\"note\":\"Courier lost the first parcel\"}").andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("SHIPPED"))
      .andExpect(jsonPath("$.trackingNumber").value("LK222"))
      .andExpect(jsonPath("$.deliveredAt").value(nullValue()))
      .andExpect(jsonPath("$.issue.open").value(false))
      .andExpect(jsonPath("$.issue.resolution").value("Courier lost the first parcel"))
      .andExpect(jsonPath("$.canReship").value(false))
      .andExpect(jsonPath("$.nextStatuses", contains("DELIVERED")))
      .andExpect(jsonPath("$.history[-1].type").value("RESHIPPED"))
      .andExpect(jsonPath("$.history[-1].note").value("New tracking number LK222. Courier lost the first parcel"));

    JsonNode view = customerView(order);
    assertFalse(view.get("canReportIssue").asBoolean(), "nothing to report until it is delivered again");
    assertEquals("SHIPPED", view.get("status").asString());

    // Delivered again: a fresh 14-day window, and the customer can report again if needed.
    setStatus(order, "DELIVERED", null).andExpect(status().isOk());
    view = customerView(order);
    assertEquals("AWAITING", view.get("receipt").asString());
    assertTrue(view.get("canReportIssue").asBoolean());
    assertEquals(Instant.parse(view.get("deliveredAt").asString()).plus(Duration.ofDays(14)), Instant.parse(view.get("receiptDeadline").asString()));
  }

  @Test void reshippingWithoutANoteExplainsItselfToTheCustomer() throws Exception {
    long order = reportedOrder();
    reship(order, "{\"trackingNumber\":\"LK333\"}").andExpect(status().isOk());
    assertEquals("We sent your order again with tracking number LK333.", customerView(order).get("issue").get("resolution").asString());
  }

  @Test void onlyAnOpenReportAllowsReshipping() throws Exception {
    long notReported = deliveredOrder();
    reship(notReported, "{\"trackingNumber\":\"LK444\"}").andExpect(status().isConflict());

    long shipped = placeOrder();
    setStatus(shipped, "SHIPPED", "LK555").andExpect(status().isOk());
    reship(shipped, "{\"trackingNumber\":\"LK666\"}").andExpect(status().isConflict());

    long reported = reportedOrder();
    reship(reported, "{\"trackingNumber\":\"  \"}").andExpect(status().isBadRequest());
    reship(reported, "{\"trackingNumber\":\"" + "x".repeat(101) + "\"}").andExpect(status().isBadRequest());
    // Customers cannot use the admin endpoint.
    mvc.perform(put("/api/admin/orders/" + reported + "/reship").header("Authorization", customer()).contentType("application/json")
      .content("{\"trackingNumber\":\"LK777\"}")).andExpect(status().isForbidden());
  }

  // ---- a late resolution still leaves the customer time to respond -----------------------------

  @Test void resolvingAfterTheWindowGivesTheCustomerSevenMoreDays() throws Exception {
    long order = reportedOrder();
    Order stored = orders.findById(order).orElseThrow();
    stored.setDeliveredAt(Instant.now().minus(Duration.ofDays(20)));
    orders.save(stored);

    mvc.perform(put("/api/admin/orders/" + order + "/issue/resolve").header("Authorization", admin()).contentType("application/json")
      .content("{\"resolution\":\"Courier says it will arrive tomorrow\"}")).andExpect(status().isOk());

    JsonNode view = customerView(order);
    assertEquals("AWAITING", view.get("receipt").asString(), "not counted as received the moment it is resolved");
    assertTrue(view.get("canConfirmReceipt").asBoolean());
    assertTrue(view.get("canReportIssue").asBoolean(), "can report again if it still does not come");
    Instant deadline = Instant.parse(view.get("receiptDeadline").asString());
    Instant resolvedAt = Instant.parse(view.get("issue").get("resolvedAt").asString());
    assertEquals(resolvedAt.plus(Duration.ofDays(7)), deadline);
  }

  @Test void anEarlyResolutionKeepsTheNormalWindow() throws Exception {
    long order = reportedOrder();
    mvc.perform(put("/api/admin/orders/" + order + "/issue/resolve").header("Authorization", admin()).contentType("application/json")
      .content("{\"resolution\":\"Found it\"}")).andExpect(status().isOk());
    JsonNode view = customerView(order);
    assertEquals(Instant.parse(view.get("deliveredAt").asString()).plus(Duration.ofDays(14)), Instant.parse(view.get("receiptDeadline").asString()));
  }

  // ---- order feedback --------------------------------------------------------------------------

  @Test void customersRateAnOrderOnceItHasArrived() throws Exception {
    long order = deliveredOrder();
    assertFalse(customerView(order).get("canGiveFeedback").asBoolean());
    customerPut(order, "feedback", "{\"rating\":5}").andExpect(status().isConflict())
      .andExpect(jsonPath("$.message", containsString("confirm you received it")));

    customerPut(order, "received", null).andExpect(status().isOk()).andExpect(jsonPath("$.canGiveFeedback").value(true));
    customerPut(order, "feedback", "{\"rating\":0}").andExpect(status().isBadRequest());
    customerPut(order, "feedback", "{\"rating\":6}").andExpect(status().isBadRequest());
    customerPut(order, "feedback", "{}").andExpect(status().isBadRequest());

    customerPut(order, "feedback", "{\"rating\":4,\"comment\":\" Lovely print \"}").andExpect(status().isOk())
      .andExpect(jsonPath("$.feedback.rating").value(4))
      .andExpect(jsonPath("$.feedback.comment").value("Lovely print"))
      .andExpect(jsonPath("$.canGiveFeedback").value(false));
    customerPut(order, "feedback", "{\"rating\":1}").andExpect(status().isConflict());

    mvc.perform(get("/api/admin/orders/" + order).header("Authorization", admin()))
      .andExpect(jsonPath("$.feedback.rating").value(4));
    mvc.perform(get("/api/admin/dashboard").header("Authorization", admin()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.orderRatings").value(greaterThanOrEqualTo(1)))
      .andExpect(jsonPath("$.orderRating").isNumber());
  }

  @Test void anOrderCountedAsReceivedCanBeRated() throws Exception {
    long order = deliveredOrder();
    Order stored = orders.findById(order).orElseThrow();
    stored.setDeliveredAt(Instant.now().minus(Duration.ofDays(15)));
    orders.save(stored);
    customerPut(order, "feedback", "{\"rating\":3}").andExpect(status().isOk());
  }

  // ---- admin list filter -----------------------------------------------------------------------

  @Test void adminsCanListOnlyOrdersWithOpenProblemsOrOneStatus() throws Exception {
    long reported = reportedOrder();
    long fine = deliveredOrder();

    String problems = mvc.perform(get("/api/admin/orders?filter=PROBLEMS&size=100").header("Authorization", admin()))
      .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    List<Long> problemIds = json.readTree(problems).get("content").valueStream().map(node -> node.get("id").asLong()).toList();
    assertTrue(problemIds.contains(reported));
    assertFalse(problemIds.contains(fine));

    String delivered = mvc.perform(get("/api/admin/orders?filter=delivered&size=100").header("Authorization", admin()))
      .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    json.readTree(delivered).get("content").valueStream().forEach(node -> assertEquals("DELIVERED", node.get("status").asString()));

    mvc.perform(get("/api/admin/orders?filter=NOPE").header("Authorization", admin())).andExpect(status().isBadRequest());
  }

  // ---- customer emails -------------------------------------------------------------------------

  @Test void customersAreNotifiedOfShippingDeliveryReshippingAndResolutions() throws Exception {
    long order = reportedOrder();
    reship(order, "{\"trackingNumber\":\"LK888\"}").andExpect(status().isOk());
    customerPut(order, "received", null).andExpect(status().isConflict()); // not delivered again yet
    setStatus(order, "DELIVERED", null).andExpect(status().isOk());
    customerPut(order, "not-received", null).andExpect(status().isOk());
    mvc.perform(put("/api/admin/orders/" + order + "/issue/resolve").header("Authorization", admin()).contentType("application/json")
      .content("{\"resolution\":\"Left with your neighbour\"}")).andExpect(status().isOk());

    assertEquals(List.of(OrderNotification.Kind.PLACED, OrderNotification.Kind.SHIPPED, OrderNotification.Kind.DELIVERED, OrderNotification.Kind.RESHIPPED,
      OrderNotification.Kind.DELIVERED, OrderNotification.Kind.ISSUE_RESOLVED), notifications.kindsFor(order));
    OrderNotification reshipped = notifications.sent.stream().filter(n -> n.orderId() == order && n.kind() == OrderNotification.Kind.RESHIPPED).findFirst().orElseThrow();
    assertEquals("LK888", reshipped.detail());
    assertEquals("aftercare-customer@example.com", reshipped.email());
  }

  @Test void aRejectedChangeSendsNoEmail() throws Exception {
    long order = placeOrder();
    setStatus(order, "SHIPPED", null).andExpect(status().isBadRequest());
    setStatus(order, "DELIVERED", null).andExpect(status().isConflict());
    assertEquals(List.of(OrderNotification.Kind.PLACED), notifications.kindsFor(order));
  }

  @Test void placingAnOrderSendsAReceipt() throws Exception {
    long order = placeOrder();
    OrderNotification placed = notifications.sent.stream().filter(n -> n.orderId() == order).findFirst().orElseThrow();
    assertEquals(OrderNotification.Kind.PLACED, placed.kind());
    assertTrue(placed.orderNumber().startsWith("PF-") && !placed.orderNumber().contains("PENDING"), placed.orderNumber());
    assertThat(placed.detail(), allOf(containsString("1 x Aftercare Vase"), containsString("Rs. 100.00"),
      containsString("Total, to pay on delivery: Rs. 450.00"), containsString("1 Road"), containsString("Colombo 00300")));
  }

  @Test void cancellationsAreEmailedSayingWhoCancelled() throws Exception {
    long byCustomer = placeOrder();
    customerPut(byCustomer, "cancel", null).andExpect(status().isOk());
    assertEquals(List.of(OrderNotification.Kind.PLACED, OrderNotification.Kind.CANCELLED), notifications.kindsFor(byCustomer));

    long byStudio = placeOrder();
    mvc.perform(put("/api/admin/orders/" + byStudio + "/status").header("Authorization", admin()).contentType("application/json")
      .content("{\"status\":\"CANCELLED\",\"note\":\"Out of filament for this colour\"}")).andExpect(status().isOk());
    assertEquals(List.of(OrderNotification.Kind.PLACED, OrderNotification.Kind.CANCELLED_BY_STUDIO), notifications.kindsFor(byStudio));
    OrderNotification cancelled = notifications.sent.stream().filter(n -> n.orderId() == byStudio && n.kind() == OrderNotification.Kind.CANCELLED_BY_STUDIO).findFirst().orElseThrow();
    assertEquals("Out of filament for this colour", cancelled.detail());
  }
}
