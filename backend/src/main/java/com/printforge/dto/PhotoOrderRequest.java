package com.printforge.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Every extra photo id of the product, in the new order. */
public record PhotoOrderRequest(@NotNull @Size(max = 50) List<@NotNull Long> ids) { }
