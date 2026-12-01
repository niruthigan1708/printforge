package com.printforge;

import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** One address can only create a few accounts an hour; other addresses are unaffected. */
@SpringBootTest(properties = "app.auth.max-registrations-per-ip=3") @AutoConfigureMockMvc
class RegistrationLimitTest {
  @Autowired MockMvc mvc;
  @Autowired ObjectMapper json;

  private ResultActions register(String email, String ip) throws Exception {
    return mvc.perform(post("/api/auth/register").with(request -> { request.setRemoteAddr(ip); return request; })
      .contentType("application/json")
      .content(json.writeValueAsString(Map.of("name", "Sign Up", "email", email, "password", "Correct-Horse-1"))));
  }

  @Test void tooManySignUpsFromOneAddressAreRefused() throws Exception {
    register("limit-1@example.com", "10.9.0.1").andExpect(status().isOk());
    register("limit-2@example.com", "10.9.0.1").andExpect(status().isOk());
    // A taken email still counts, so the form cannot be used to probe addresses endlessly.
    register("limit-2@example.com", "10.9.0.1").andExpect(status().isConflict());

    register("limit-3@example.com", "10.9.0.1")
      .andExpect(status().isTooManyRequests())
      .andExpect(jsonPath("$.message", containsString("Too many accounts")));

    register("limit-3@example.com", "10.9.0.2").andExpect(status().isOk());
  }
}
