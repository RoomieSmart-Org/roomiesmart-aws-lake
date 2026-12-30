package com.roomiesmart.iot.application.service;

import com.roomiesmart.iot.domain.model.AlertLevel;
import com.roomiesmart.iot.domain.model.BillingInvoiceCreatedEvent;
import com.roomiesmart.iot.domain.model.MeterReading;
import com.roomiesmart.iot.domain.model.MeterType;
import com.roomiesmart.iot.domain.model.MeterValidationResultEvent;
import com.roomiesmart.iot.domain.port.in.BillingSagaParticipantUseCase;
import com.roomiesmart.iot.domain.port.in.IotIngestionUseCase;
import com.roomiesmart.iot.domain.port.out.MeterReadingRepositoryPort;
import com.roomiesmart.iot.domain.port.out.SagaReplyPublisherPort;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;

public class IotIngestionService implements IotIngestionUseCase, BillingSagaParticipantUseCase {

    private static final BigDecimal MAX_SAGA_INVOICE_AMOUNT = new BigDecimal("10000");
    private static final BigDecimal ELECTRICITY_WARNING = new BigDecimal("300");
    private static final BigDecimal ELECTRICITY_CRITICAL = new BigDecimal("500");
    private static final BigDecimal WATER_WARNING = new BigDecimal("30");
    private static final BigDecimal WATER_CRITICAL = new BigDecimal("50");
    private static final BigDecimal TEMP_HIGH_WARNING = new BigDecimal("35");
    private static final BigDecimal TEMP_HIGH_CRITICAL = new BigDecimal("45");
    private static final BigDecimal TEMP_LOW_WARNING = new BigDecimal("5");
    private static final BigDecimal TEMP_LOW_CRITICAL = BigDecimal.ZERO;
    private static final Duration RECENT_CRITICAL_WINDOW = Duration.ofHours(24);

    private final MeterReadingRepositoryPort repositoryPort;
    private final SagaReplyPublisherPort sagaReplyPublisherPort;

    public IotIngestionService(
            MeterReadingRepositoryPort repositoryPort,
            SagaReplyPublisherPort sagaReplyPublisherPort) {
        this.repositoryPort = Objects.requireNonNull(repositoryPort, "repositoryPort is required");
        this.sagaReplyPublisherPort = Objects.requireNonNull(sagaReplyPublisherPort, "sagaReplyPublisherPort is required");
    }

    @Override
    public MeterReading ingestReading(IngestReadingCommand command) {
        Objects.requireNonNull(command, "command is required");
        if (command.propertyId() == null) {
            throw new IllegalArgumentException("propertyId es obligatorio.");
        }
        if (command.deviceId() == null || command.deviceId().isBlank()) {
            throw new IllegalArgumentException("deviceId es obligatorio.");
        }
        if (command.meterType() == null) {
            throw new IllegalArgumentException("meterType es obligatorio.");
        }
        if (command.value() == null) {
            throw new IllegalArgumentException("value es obligatorio.");
        }
        if (command.meterType() != MeterType.TEMPERATURE && command.value().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("La lectura de medidor no puede ser negativa para " + command.meterType());
        }

        String resolvedUnit = (command.unit() == null || command.unit().isBlank())
                ? defaultUnitFor(command.meterType())
                : command.unit().trim();
        AlertLevel alertLevel = evaluateAlertLevel(command.meterType(), command.value());
        Instant recordedAt = command.recordedAt() != null ? command.recordedAt() : Instant.now();

        MeterReading reading = new MeterReading(
                UUID.randomUUID(),
                command.propertyId(),
                command.deviceId().trim(),
                command.meterType(),
                command.value(),
                resolvedUnit,
                alertLevel,
                recordedAt
        );
        return repositoryPort.save(reading);
    }

    @Override
    public List<MeterReading> getReadingsByProperty(UUID propertyId) {
        Objects.requireNonNull(propertyId, "propertyId es obligatorio.");
        return repositoryPort.findByPropertyId(propertyId);
    }

    @Override
    public List<MeterReading> getAlerts() {
        return repositoryPort.findAlerts();
    }

    @Override
    public MeterValidationResultEvent validateInvoiceForSaga(BillingInvoiceCreatedEvent event) {
        Objects.requireNonNull(event, "event is required");
        Instant now = Instant.now();

        if (event.amount() == null || event.amount().compareTo(BigDecimal.ZERO) <= 0) {
            MeterValidationResultEvent rejected = new MeterValidationResultEvent(
                    event.invoiceId(),
                    event.propertyId(),
                    false,
                    "Monto de factura invalido (debe ser mayor a 0).",
                    now
            );
            sagaReplyPublisherPort.publishMeterRejected(rejected);
            return rejected;
        }

        if (event.amount().compareTo(MAX_SAGA_INVOICE_AMOUNT) > 0) {
            MeterValidationResultEvent rejected = new MeterValidationResultEvent(
                    event.invoiceId(),
                    event.propertyId(),
                    false,
                    "Monto excede el limite maximo permitido para validacion automatica de medidor (10000).",
                    now
            );
            sagaReplyPublisherPort.publishMeterRejected(rejected);
            return rejected;
        }

        if (hasAnomalyFlag(event.meterReadingId())) {
            MeterValidationResultEvent rejected = new MeterValidationResultEvent(
                    event.invoiceId(),
                    event.propertyId(),
                    false,
                    "Se detecto bandera de anomalia en la lectura del medidor (" + event.meterReadingId() + ").",
                    now
            );
            sagaReplyPublisherPort.publishMeterRejected(rejected);
            return rejected;
        }

        Instant windowStart = now.minus(RECENT_CRITICAL_WINDOW);
        if (event.propertyId() != null && repositoryPort.existsCriticalAlertSince(event.propertyId(), windowStart)) {
            MeterValidationResultEvent rejected = new MeterValidationResultEvent(
                    event.invoiceId(),
                    event.propertyId(),
                    false,
                    "La propiedad registra una alerta CRITICAL reciente en medidores IoT.",
                    now
            );
            sagaReplyPublisherPort.publishMeterRejected(rejected);
            return rejected;
        }

        MeterValidationResultEvent confirmed = new MeterValidationResultEvent(
                event.invoiceId(),
                event.propertyId(),
                true,
                "Lecturas de medidor verificadas sin anomalias criticas.",
                now
        );
        sagaReplyPublisherPort.publishMeterConfirmed(confirmed);
        return confirmed;
    }

    public AlertLevel evaluateAlertLevel(MeterType meterType, BigDecimal value) {
        return switch (meterType) {
            case ELECTRICITY -> {
                if (value.compareTo(ELECTRICITY_CRITICAL) >= 0) {
                    yield AlertLevel.CRITICAL;
                }
                if (value.compareTo(ELECTRICITY_WARNING) >= 0) {
                    yield AlertLevel.WARNING;
                }
                yield AlertLevel.NORMAL;
            }
            case WATER -> {
                if (value.compareTo(WATER_CRITICAL) >= 0) {
                    yield AlertLevel.CRITICAL;
                }
                if (value.compareTo(WATER_WARNING) >= 0) {
                    yield AlertLevel.WARNING;
                }
                yield AlertLevel.NORMAL;
            }
            case TEMPERATURE -> {
                if (value.compareTo(TEMP_HIGH_CRITICAL) >= 0 || value.compareTo(TEMP_LOW_CRITICAL) <= 0) {
                    yield AlertLevel.CRITICAL;
                }
                if (value.compareTo(TEMP_HIGH_WARNING) >= 0 || value.compareTo(TEMP_LOW_WARNING) <= 0) {
                    yield AlertLevel.WARNING;
                }
                yield AlertLevel.NORMAL;
            }
        };
    }

    private boolean hasAnomalyFlag(String meterReadingId) {
        if (meterReadingId == null || meterReadingId.isBlank()) {
            return false;
        }
        String normalized = meterReadingId.trim().toUpperCase(Locale.ROOT);
        return normalized.contains("ANOMALY") || normalized.contains("CRITICAL") || normalized.contains("FAULT");
    }

    private String defaultUnitFor(MeterType meterType) {
        return switch (meterType) {
            case ELECTRICITY -> "kWh";
            case WATER -> "m3";
            case TEMPERATURE -> "C";
        };
    }
}
