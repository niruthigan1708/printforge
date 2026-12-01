package com.printforge.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Component;

/**
 * Sends emails in the background, so no request ever waits for the mail server. Placing an order,
 * changing its status or asking for a password reset answers as soon as the change is saved; the
 * email follows a moment later. A slow or hung mail server can then only hold up these two
 * threads (and only until the SMTP timeouts in application.yml), never a customer's request.
 *
 * <p>If the queue is ever full (the mail server has been down for a long time), further emails are
 * dropped with an error in the log rather than slowing requests down. On shutdown, queued emails
 * get a short grace period to go out.
 */
@Component
public class MailQueue implements DisposableBean {
  private static final Logger log = LoggerFactory.getLogger(MailQueue.class);
  private static final int THREADS = 2;
  private static final int CAPACITY = 1000;

  private final ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();

  public MailQueue() {
    executor.setCorePoolSize(THREADS);
    executor.setMaxPoolSize(THREADS);
    executor.setQueueCapacity(CAPACITY);
    executor.setThreadNamePrefix("mail-");
    executor.setWaitForTasksToCompleteOnShutdown(true);
    executor.setAwaitTerminationSeconds(30);
    executor.setRejectedExecutionHandler((task, pool) ->
      log.error("The email queue is full ({} waiting), so an email was dropped. Is the mail server reachable?", CAPACITY));
    executor.initialize();
  }

  /** Runs {@code send} on a mail thread. {@code what} names the email in the log if it fails. */
  public void submit(String what, Runnable send) {
    executor.execute(() -> {
      try {
        send.run();
      } catch (RuntimeException e) {
        log.error("Could not send {}", what, e);
      }
    });
  }

  @Override public void destroy() { executor.shutdown(); }
}
