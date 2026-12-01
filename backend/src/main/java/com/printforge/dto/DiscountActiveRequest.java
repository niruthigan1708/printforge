package com.printforge.dto;

import jakarta.validation.constraints.NotNull;

public record DiscountActiveRequest(@NotNull Boolean active) { }
