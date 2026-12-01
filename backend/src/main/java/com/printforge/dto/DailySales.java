package com.printforge.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/** One day on the dashboard's sales chart (in the shop's time zone); cancelled orders excluded. */
public record DailySales(LocalDate date, long orders, BigDecimal revenue) { }
