package com.roomiesmart.iot.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record BillingInvoiceCreatedEvent(
        UUID invoiceId,
        UUID propertyId,
        String userId,
        BigDecimal amount,
        String meterReadingId,
        Instant occurredAt
) {
}
