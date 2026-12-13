package com.roomiesmart.billing.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class SagaEvents {

    private SagaEvents() {
    }

    public record InvoiceCreatedEvent(
            UUID invoiceId,
            UUID propertyId,
            String userId,
            BigDecimal amount,
            String meterReadingId,
            Instant occurredAt
    ) {
    }

    public record MeterValidationReplyEvent(
            UUID invoiceId,
            UUID propertyId,
            boolean confirmed,
            String reason,
            Instant occurredAt
    ) {
    }

    public record PropertyValidationResult(
            UUID propertyId,
            boolean exists,
            String title,
            boolean fallbackUsed
    ) {
    }
}
