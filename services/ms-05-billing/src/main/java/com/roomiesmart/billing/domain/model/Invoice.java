package com.roomiesmart.billing.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record Invoice(
        UUID id,
        UUID propertyId,
        String userId,
        BigDecimal amount,
        String description,
        String meterReadingId,
        InvoiceStatus status,
        String compensationReason,
        Instant createdAt,
        Instant updatedAt
) {

    public Invoice withStatus(InvoiceStatus nextStatus, String reason, Instant now) {
        return new Invoice(
                id,
                propertyId,
                userId,
                amount,
                description,
                meterReadingId,
                nextStatus,
                reason,
                createdAt,
                now
        );
    }
}
