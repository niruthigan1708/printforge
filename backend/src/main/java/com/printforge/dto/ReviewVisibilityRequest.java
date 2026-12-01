package com.printforge.dto;

import jakarta.validation.constraints.NotNull;

/** Hides a review from the shop (or shows it again). */
public record ReviewVisibilityRequest(@NotNull Boolean hidden) { }
