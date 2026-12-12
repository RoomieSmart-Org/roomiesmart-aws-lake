package com.roomiesmart.iot.domain.model;

import java.time.Instant;
import java.util.UUID;

public record MeterValidationResultEvent(
        UUID invoiceId,
        UUID propertyId,
        boolean confirmed,
        String reason,
        Instant occurredAt
) {
}
