package com.roomiesmart.iot.infrastructure.adapter.out.persistence;

import com.roomiesmart.iot.domain.model.AlertLevel;
import com.roomiesmart.iot.domain.model.MeterReading;
import com.roomiesmart.iot.domain.model.MeterType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "meter_readings",
        indexes = {
                @Index(name = "idx_meter_readings_property_recorded", columnList = "property_id, recorded_at"),
                @Index(name = "idx_meter_readings_alert_level", columnList = "alert_level")
        }
)
public class MeterReadingJpaEntity {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "property_id", nullable = false)
    private UUID propertyId;

    @Column(name = "device_id", nullable = false, length = 120)
    private String deviceId;

    @Enumerated(EnumType.STRING)
    @Column(name = "meter_type", nullable = false, length = 32)
    private MeterType meterType;

    @Column(name = "reading_value", nullable = false, precision = 12, scale = 3)
    private BigDecimal value;

    @Column(name = "unit", nullable = false, length = 32)
    private String unit;

    @Enumerated(EnumType.STRING)
    @Column(name = "alert_level", nullable = false, length = 20)
    private AlertLevel alertLevel;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    protected MeterReadingJpaEntity() {
    }

    public MeterReadingJpaEntity(
            UUID id,
            UUID propertyId,
            String deviceId,
            MeterType meterType,
            BigDecimal value,
            String unit,
            AlertLevel alertLevel,
            Instant recordedAt) {
        this.id = id;
        this.propertyId = propertyId;
        this.deviceId = deviceId;
        this.meterType = meterType;
        this.value = value;
        this.unit = unit;
        this.alertLevel = alertLevel;
        this.recordedAt = recordedAt;
    }

    public static MeterReadingJpaEntity fromDomain(MeterReading reading) {
        return new MeterReadingJpaEntity(
                reading.id(),
                reading.propertyId(),
                reading.deviceId(),
                reading.meterType(),
                reading.value(),
                reading.unit(),
                reading.alertLevel(),
                reading.recordedAt()
        );
    }

    public MeterReading toDomain() {
        return new MeterReading(id, propertyId, deviceId, meterType, value, unit, alertLevel, recordedAt);
    }
}
