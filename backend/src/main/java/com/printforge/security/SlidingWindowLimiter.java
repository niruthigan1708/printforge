package com.printforge.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Allows at most {@code limit} actions per key (an email, an IP...) within any sliding
 * {@code window}. Used to stop forms that send email or create accounts from being abused.
 *
 * <p>State is in memory, so it resets on restart and is per instance, like
 * {@link LoginAttemptService}: enough for a single-node deployment.
 */
public class SlidingWindowLimiter {
  private static final int PRUNE_ABOVE_KEYS = 10_000;

  private final Duration window;
  private final Clock clock;
  private final Map<String, Deque<Instant>> recent = new ConcurrentHashMap<>();

  public SlidingWindowLimiter(Duration window) { this(window, Clock.systemUTC()); }

  public SlidingWindowLimiter(Duration window, Clock clock) {
    this.window = window;
    this.clock = clock;
  }

  /** Records the action and returns true, or returns false (recording nothing) if over the limit. */
  public boolean tryAcquire(String key, int limit) {
    Instant cutoff = clock.instant().minus(window);
    if (recent.size() > PRUNE_ABOVE_KEYS) {
      // Keep memory bounded under a spray of random keys: drop those with no recent actions.
      recent.entrySet().removeIf(entry -> { synchronized (entry.getValue()) {
        return entry.getValue().isEmpty() || entry.getValue().peekLast().isBefore(cutoff); } });
    }
    Deque<Instant> times = recent.computeIfAbsent(key, k -> new ArrayDeque<>());
    synchronized (times) {
      while (!times.isEmpty() && times.peekFirst().isBefore(cutoff)) times.pollFirst();
      if (times.size() >= limit) return false;
      times.addLast(clock.instant());
      return true;
    }
  }
}
