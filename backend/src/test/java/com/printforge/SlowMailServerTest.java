package com.printforge;

import tools.jackson.databind.ObjectMapper;
import com.printforge.entity.Category;
import com.printforge.entity.Product;
import com.printforge.entity.Role;
import com.printforge.repository.CategoryRepository;
import com.printforge.repository.ProductRepository;
import com.printforge.support.TestTokens;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Regression: emails used to be sent inside the request, with no SMTP timeout. A mail server that
 * stopped answering then hung checkout after the order was already saved (so customers retried and
 * ordered twice), and made password reset requests for real accounts hang while unknown addresses
 * answered at once (revealing who has an account). Here the mail server accepts connections and
 * never answers; requests must still come back straight away.
 */
@SpringBootTest @AutoConfigureMockMvc
class SlowMailServerTest {
  /** Accepts TCP connections (the OS completes the handshake) but never says a word. */
  private static final ServerSocket SILENT_MAIL_SERVER = openSilentServer();
  /** Far longer than any request may take, so a request that waits for the mail server fails. */
  private static final int MAIL_TIMEOUT_MS = 8000;
  private static final long FAST_MS = 3000;

  private static ServerSocket openSilentServer() {
    try {
      return new ServerSocket(0, 50, InetAddress.getLoopbackAddress());
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  @DynamicPropertySource
  static void mailServer(DynamicPropertyRegistry registry) {
    registry.add("spring.mail.host", () -> "127.0.0.1");
    registry.add("spring.mail.port", SILENT_MAIL_SERVER::getLocalPort);
    registry.add("MAIL_SMTP_AUTH", () -> "false");
    registry.add("MAIL_STARTTLS", () -> "false");
    registry.add("MAIL_TIMEOUT_MS", () -> String.valueOf(MAIL_TIMEOUT_MS));
  }

  @AfterAll static void closeServer() throws IOException { SILENT_MAIL_SERVER.close(); }

  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;
  @Autowired TestTokens tokens;
  @Autowired CategoryRepository categories;
  @Autowired ProductRepository products;

  private static long millisSince(long start) { return (System.nanoTime() - start) / 1_000_000; }

  @Test void placingAnOrderDoesNotWaitForTheMailServer() throws Exception {
    Category category = categories.save(new Category("Slow Mail Category", "desc"));
    Product product = new Product();
    product.setName("Slow Mail Clip");
    product.setDescription("desc");
    product.setPrice(new BigDecimal("200.00"));
    product.setStockQuantity(10);
    product.setMaterial("PLA");
    product.setColor("Red");
    product.setCategory(category);
    product = products.save(product);
    var body = Map.of("items", List.of(Map.of("productId", product.getId(), "quantity", 1)),
      "shippingName", "Jane", "shippingPhone", "0771234567", "shippingAddress", "1 Road", "shippingCity", "Colombo", "shippingPostalCode", "00300");

    long start = System.nanoTime();
    mvc.perform(post("/api/orders").header("Authorization", "Bearer " + tokens.tokenFor("slow-mail-customer@example.com", Role.CUSTOMER))
      .contentType("application/json").content(json.writeValueAsString(body))).andExpect(status().isOk());
    long took = millisSince(start);
    assertTrue(took < FAST_MS, "placing an order took " + took + " ms waiting for the mail server");
  }

  @Test void aPasswordResetForARealAccountAnswersAsFastAsForAnUnknownOne() throws Exception {
    tokens.tokenFor("slow-mail-reset@example.com", Role.CUSTOMER);
    long start = System.nanoTime();
    mvc.perform(post("/api/auth/forgot-password").with(r -> { r.setRemoteAddr("10.77.0.1"); return r; })
      .contentType("application/json").content(json.writeValueAsString(Map.of("email", "slow-mail-reset@example.com"))))
      .andExpect(status().isAccepted());
    long took = millisSince(start);
    assertTrue(took < FAST_MS, "a reset request for a real account took " + took + " ms waiting for the mail server");
  }
}
