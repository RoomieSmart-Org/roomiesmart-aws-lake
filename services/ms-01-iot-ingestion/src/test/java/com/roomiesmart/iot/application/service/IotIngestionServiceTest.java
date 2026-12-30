package com.roomiesmart.iot.application.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.roomiesmart.iot.domain.model.AlertLevel;
import com.roomiesmart.iot.domain.model.BillingInvoiceCreatedEvent;
import com.roomiesmart.iot.domain.model.MeterReading;
import com.roomiesmart.iot.domain.model.MeterType;
import com.roomiesmart.iot.domain.model.MeterValidationResultEvent;
import com.roomiesmart.iot.domain.port.out.MeterReadingRepositoryPort;
import com.roomiesmart.iot.domain.port.out.SagaReplyPublisherPort;
import com.roomiesmart.iot.infrastructure.adapter.in.mqtt.MqttMeterSubscriber;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class IotIngestionServiceTest {

    @Mock
    private MeterReadingRepositoryPort repositoryPort;

    @Mock
    private SagaReplyPublisherPort sagaReplyPublisherPort;

    private IotIngestionService iotIngestionService;
    private MqttMeterSubscriber mqttMeterSubscriber;

    @BeforeEach
    void setUp() {
        iotIngestionService = new IotIngestionService(repositoryPort, sagaReplyPublisherPort);
        mqttMeterSubscriber = new MqttMeterSubscriber(
                iotIngestionService,
                new ObjectMapper(),
                "tcp://localhost:1883",
                "roomiesmart/meters/+/reading",
                "test-client",
                "",
                "",
                1000L
        );
    }

    @Test
    void mqttPayloadExceedingThresholdGeneratesCriticalAlert() {
        UUID propertyId = UUID.randomUUID();
        when(repositoryPort.save(any(MeterReading.class))).thenAnswer(inv -> inv.getArgument(0));

        String jsonPayload = """
                {
                  "propertyId": "%s",
                  "meterType": "ELECTRICITY",
                  "value": 640.5,
                  "unit": "kWh"
                }
                """.formatted(propertyId);

        MeterReading saved = mqttMeterSubscriber.processMqttPayload(
                "roomiesmart/meters/meter-ele-01/reading",
                jsonPayload
        );

        assertEquals(propertyId, saved.propertyId());
        assertEquals("meter-ele-01", saved.deviceId());
        assertEquals(MeterType.ELECTRICITY, saved.meterType());
        assertEquals(AlertLevel.CRITICAL, saved.alertLevel());
        verify(repositoryPort).save(any(MeterReading.class));
    }

    @Test
    void sagaValidatesCleanInvoiceAndPublishesMeterConfirmed() {
        UUID invoiceId = UUID.randomUUID();
        UUID propertyId = UUID.randomUUID();
        when(repositoryPort.existsCriticalAlertSince(eq(propertyId), any(Instant.class))).thenReturn(false);

        BillingInvoiceCreatedEvent event = new BillingInvoiceCreatedEvent(
                invoiceId,
                propertyId,
                "tenant-101",
                new BigDecimal("420.00"),
                "reading-ok-2026",
                Instant.now()
        );

        MeterValidationResultEvent result = iotIngestionService.validateInvoiceForSaga(event);

        assertTrue(result.confirmed());
        assertEquals(invoiceId, result.invoiceId());
        verify(sagaReplyPublisherPort).publishMeterConfirmed(result);
        verify(sagaReplyPublisherPort, never()).publishMeterRejected(any());
    }

    @Test
    void sagaRejectsInvoiceWithInvalidAmount() {
        UUID invoiceId = UUID.randomUUID();
        UUID propertyId = UUID.randomUUID();

        BillingInvoiceCreatedEvent event = new BillingInvoiceCreatedEvent(
                invoiceId,
                propertyId,
                "tenant-101",
                new BigDecimal("15000.00"),
                "reading-2026",
                Instant.now()
        );

        MeterValidationResultEvent result = iotIngestionService.validateInvoiceForSaga(event);

        assertFalse(result.confirmed());
        assertTrue(result.reason().contains("10000"));
        verify(sagaReplyPublisherPort).publishMeterRejected(result);
        verify(sagaReplyPublisherPort, never()).publishMeterConfirmed(any());
    }

    @Test
    void sagaRejectsInvoiceWhenPropertyHasRecentCriticalAlert() {
        UUID invoiceId = UUID.randomUUID();
        UUID propertyId = UUID.randomUUID();
        when(repositoryPort.existsCriticalAlertSince(eq(propertyId), any(Instant.class))).thenReturn(true);

        BillingInvoiceCreatedEvent event = new BillingInvoiceCreatedEvent(
                invoiceId,
                propertyId,
                "tenant-101",
                new BigDecimal("250.00"),
                "reading-ok-2026",
                Instant.now()
        );

        MeterValidationResultEvent result = iotIngestionService.validateInvoiceForSaga(event);

        assertFalse(result.confirmed());
        assertTrue(result.reason().contains("CRITICAL"));
        ArgumentCaptor<MeterValidationResultEvent> captor = ArgumentCaptor.forClass(MeterValidationResultEvent.class);
        verify(sagaReplyPublisherPort).publishMeterRejected(captor.capture());
        assertEquals(invoiceId, captor.getValue().invoiceId());
        verify(sagaReplyPublisherPort, never()).publishMeterConfirmed(any());
    }

    @Test
    void sagaRejectsInvoiceWhenMeterReadingHasAnomalyFlag() {
        UUID invoiceId = UUID.randomUUID();
        UUID propertyId = UUID.randomUUID();

        BillingInvoiceCreatedEvent event = new BillingInvoiceCreatedEvent(
                invoiceId,
                propertyId,
                "tenant-101",
                new BigDecimal("180.00"),
                "ANOMALY-SPIKE-99",
                Instant.now()
        );

        MeterValidationResultEvent result = iotIngestionService.validateInvoiceForSaga(event);

        assertFalse(result.confirmed());
        assertTrue(result.reason().contains("ANOMALY-SPIKE-99"));
        verify(sagaReplyPublisherPort).publishMeterRejected(result);
        verify(sagaReplyPublisherPort, never()).publishMeterConfirmed(any());
    }
}
