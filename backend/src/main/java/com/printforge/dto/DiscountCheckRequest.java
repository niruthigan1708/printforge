package com.printforge.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** "Does this code work on my cart?" The subtotal only sizes the preview; orders are priced on the server. */
public record DiscountCheckRequest(@NotBlank @Size(max = 30) String code, @NotNull @DecimalMin("0") BigDecimal subtotal) { }
