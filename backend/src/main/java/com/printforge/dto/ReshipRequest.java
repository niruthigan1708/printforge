package com.printforge.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import static com.printforge.dto.FieldLimits.*;

/**
 * Sends a reported-missing order again.
 *
 * @param trackingNumber the new shipment's tracking number (required)
 * @param note           optional explanation, shown to the customer
 */
public record ReshipRequest(@NotBlank @Size(max = TRACKING_NUMBER) String trackingNumber, @Size(max = LONG_TEXT) String note) { }
