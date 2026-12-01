package com.printforge.dto;

import java.math.BigDecimal;

/** A code that works on the cart: what it is called, how it is described, and the money off. */
public record DiscountCheckResponse(String code, String description, BigDecimal discountAmount) { }
