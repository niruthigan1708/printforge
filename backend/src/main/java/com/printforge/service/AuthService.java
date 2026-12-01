package com.printforge.service;

import com.printforge.dto.*;
import com.printforge.entity.Role;
import com.printforge.entity.User;
import com.printforge.repository.UserRepository;
import com.printforge.security.JwtService;
import com.printforge.security.LoginAttemptService;
import com.printforge.security.SlidingWindowLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Duration;

@Service
public class AuthService {
  /** A freshly issued session: the token goes into the session cookie, the user into the response body. */
  public record IssuedSession(String token, AuthResponse user) { }

  private final UserRepository users; private final PasswordEncoder encoder; private final JwtService jwt; private final LoginAttemptService loginAttempts;
  /** Sign-ups allowed per client IP per hour, so one machine cannot mass-create accounts. */
  private final int maxRegistrationsPerIp;
  private final SlidingWindowLimiter registrations = new SlidingWindowLimiter(Duration.ofHours(1));

  public AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwt, LoginAttemptService loginAttempts,
                     @Value("${app.auth.max-registrations-per-ip:10}") int maxRegistrationsPerIp) {
    this.users = users;
    this.encoder = encoder;
    this.jwt = jwt;
    this.loginAttempts = loginAttempts;
    this.maxRegistrationsPerIp = maxRegistrationsPerIp;
  }

  public IssuedSession register(AuthRequest request, String clientIp) {
    // Every attempt counts, including ones for an email that is taken, which also slows down
    // probing which addresses have an account.
    if (!registrations.tryAcquire(clientIp == null ? "unknown" : clientIp, maxRegistrationsPerIp)) {
      throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many accounts were created from this network. Please try again in an hour.");
    }
    if (users.existsByEmailIgnoreCase(request.email())) throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
    User user = new User(); user.setName(request.name()); user.setEmail(request.email().toLowerCase()); user.setPassword(encoder.encode(request.password())); user.setRole(Role.CUSTOMER);
    user = users.save(user); return issue(user);
  }
  /** Revokes every token issued to this user (all devices), by bumping their token version. */
  @Transactional
  public void logout(String email) {
    users.findByEmailIgnoreCase(email).ifPresent(user -> user.setTokenVersion(user.getTokenVersion() + 1));
  }

  public IssuedSession login(LoginRequest request, String clientIp) {
    // Checked before the password, so a locked-out guesser learns nothing from further tries.
    loginAttempts.checkAllowed(request.email(), clientIp);
    User user = users.findByEmailIgnoreCase(request.email()).orElse(null);
    // Unknown emails count as failures too, so the limit can't be dodged by probing addresses.
    if (user == null || !encoder.matches(request.password(), user.getPassword())) {
      loginAttempts.recordFailure(request.email(), clientIp);
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
    }
    loginAttempts.recordSuccess(request.email());
    return issue(user);
  }

  /** The signed-in user, for restoring a browser session from its cookie. */
  public AuthResponse currentUser(String email) {
    return users.findByEmailIgnoreCase(email).map(AuthResponse::from).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication is required"));
  }

  private IssuedSession issue(User user) { return new IssuedSession(jwt.create(user), AuthResponse.from(user)); }
}
