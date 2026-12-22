package com.roomiesmart.billing.infrastructure.adapter.out.persistence;

import com.roomiesmart.billing.domain.model.InvoiceStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "invoices")
public class InvoiceJpaEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    @Column(name = "property_id", nullable = false)
    private UUID propertyId;

    @Column(name = "user_id", nullable = false, length = 100)
    private String userId;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(length = 500)
    private String description;

    @Column(name = "meter_reading_id", length = 100)
    private String meterReadingId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private InvoiceStatus status;

    @Column(name = "compensation_reason", length = 500)
    private String compensationReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected InvoiceJpaEntity() {
    }

    public InvoiceJpaEntity(
            UUID id,
            UUID propertyId,
            String userId,
            BigDecimal amount,
            String description,
            String meterReadingId,
            InvoiceStatus status,
            String compensationReason,
            Instant createdAt,
            Instant updatedAt) {
        this.id = id;
        this.propertyId = propertyId;
        this.userId = userId;
        this.amount = amount;
        this.description = description;
        this.meterReadingId = meterReadingId;
        this.status = status;
        this.compensationReason = compensationReason;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public UUID getId() {
        return id;
    }

    public UUID getPropertyId() {
        return propertyId;
    }

    public String getUserId() {
        return userId;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public String getDescription() {
        return description;
    }

    public String getMeterReadingId() {
        return meterReadingId;
    }

    public InvoiceStatus getStatus() {
        return status;
    }

    public String getCompensationReason() {
        return compensationReason;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
