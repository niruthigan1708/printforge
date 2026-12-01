package com.printforge.dto;

import java.math.BigDecimal;

/** A best seller on the dashboard: units sold and their value over the chart's period. */
public record TopProduct(Long productId, String name, long unitsSold, BigDecimal revenue) { }
