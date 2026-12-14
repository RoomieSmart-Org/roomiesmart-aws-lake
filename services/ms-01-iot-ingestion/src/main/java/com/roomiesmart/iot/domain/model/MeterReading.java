package com.roomiesmart.iot.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record MeterReading(
        UUID id,
        UUID propertyId,
        String deviceId,
        MeterType meterType,
        BigDecimal value,
        String unit,
        AlertLevel alertLevel,
        Instant recordedAt
) {
    public MeterReading {
        Objects.requireNonNull(id, "id is required");
        Objects.requireNonNull(propertyId, "propertyId is required");
        if (deviceId == null || deviceId.isBlank()) {
            throw new IllegalArgumentException("deviceId is required");
        }
        Objects.requireNonNull(meterType, "meterType is required");
        Objects.requireNonNull(value, "value is required");
        if (unit == null || unit.isBlank()) {
            throw new IllegalArgumentException("unit is required");
        }
        Objects.requireNonNull(alertLevel, "alertLevel is required");
        Objects.requireNonNull(recordedAt, "recordedAt is required");
    }
}
