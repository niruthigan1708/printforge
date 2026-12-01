package com.printforge.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import static com.printforge.dto.FieldLimits.*;

/** A 1-5 star rating with an optional comment: a product review or feedback on an order. */
public record RatingRequest(@NotNull @Min(1) @Max(5) Integer rating, @Size(max = LONG_TEXT) String comment) { }
