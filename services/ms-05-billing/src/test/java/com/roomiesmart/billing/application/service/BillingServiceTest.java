package com.roomiesmart.billing.application.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomiesmart.billing.domain.exception.BillingException;
import com.roomiesmart.billing.domain.model.Invoice;
import com.roomiesmart.billing.domain.model.InvoiceStatus;
import com.roomiesmart.billing.domain.model.SagaEvents.InvoiceCreatedEvent;
import com.roomiesmart.billing.domain.model.SagaEvents.MeterValidationReplyEvent;
import com.roomiesmart.billing.domain.model.SagaEvents.PropertyValidationResult;
import com.roomiesmart.billing.domain.port.out.InvoiceRepositoryPort;
import com.roomiesmart.billing.domain.port.out.PropertyValidationPort;
import com.roomiesmart.billing.domain.port.out.SagaEventPublisherPort;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class BillingServiceTest {

    @Mock
    private InvoiceRepositoryPort invoiceRepository;
    @Mock
    private PropertyValidationPort propertyValidationPort;
    @Mock
    private SagaEventPublisherPort sagaEventPublisher;

    private BillingService billingService;

    @BeforeEach
    void setUp() {
        billingService = new BillingService(invoiceRepository, propertyValidationPort, sagaEventPublisher);
    }

    @Test
    void createInvoiceShouldPersistPendingAndPublishSagaCreatedEvent() {
        UUID propertyId = UUID.randomUUID();
        when(propertyValidationPort.validateProperty(propertyId))
                .thenReturn(new PropertyValidationResult(propertyId, true, "Loft Chapinero", false));
        when(invoiceRepository.save(any(Invoice.class))).thenAnswer(inv -> inv.getArgument(0));

        Invoice created = billingService.createInvoice(
                propertyId,
                "landlord-1",
                new BigDecimal("450.00"),
                "Renta y agua noviembre",
                "reading-99"
        );

        assertNotNull(created.id());
        assertEquals(InvoiceStatus.PENDING, created.status());
        assertEquals(propertyId, created.propertyId());
        assertEquals("landlord-1", created.userId());
        assertNull(created.compensationReason());

        ArgumentCaptor<InvoiceCreatedEvent> eventCaptor = ArgumentCaptor.forClass(InvoiceCreatedEvent.class);
        verify(sagaEventPublisher).publishInvoiceCreated(eventCaptor.capture());
        InvoiceCreatedEvent published = eventCaptor.getValue();
        assertEquals(created.id(), published.invoiceId());
        assertEquals(propertyId, published.propertyId());
        assertEquals(new BigDecimal("450.00"), published.amount());
        assertEquals("reading-99", published.meterReadingId());
    }

    @Test
    void createInvoiceShouldThrowWhenPropertyDoesNotExist() {
        UUID propertyId = UUID.randomUUID();
        when(propertyValidationPort.validateProperty(propertyId))
                .thenReturn(new PropertyValidationResult(propertyId, false, null, false));

        var ex = assertThrows(BillingException.class, () ->
                billingService.createInvoice(propertyId, "landlord-1", new BigDecimal("200.00"), "Renta", null));

        assertEquals("PROPERTY_NOT_FOUND", ex.getCode());
        verify(invoiceRepository, never()).save(any());
        verify(sagaEventPublisher, never()).publishInvoiceCreated(any());
    }

    @Test
    void handleMeterConfirmedShouldTransitionPendingToConfirmed() {
        Invoice pending = sampleInvoice(InvoiceStatus.PENDING);
        when(invoiceRepository.findById(pending.id())).thenReturn(Optional.of(pending));
        when(invoiceRepository.save(any(Invoice.class))).thenAnswer(inv -> inv.getArgument(0));

        var reply = new MeterValidationReplyEvent(
                pending.id(), pending.propertyId(), true, "Lectura de medidor validada", Instant.now());

        Invoice confirmed = billingService.handleMeterConfirmed(reply);

        assertEquals(InvoiceStatus.CONFIRMED, confirmed.status());
        assertNull(confirmed.compensationReason());
        verify(invoiceRepository).save(any(Invoice.class));
    }

    @Test
    void handleMeterRejectedShouldCompensatePendingInvoiceWithReason() {
        Invoice pending = sampleInvoice(InvoiceStatus.PENDING);
        when(invoiceRepository.findById(pending.id())).thenReturn(Optional.of(pending));
        when(invoiceRepository.save(any(Invoice.class))).thenAnswer(inv -> inv.getArgument(0));

        var reply = new MeterValidationReplyEvent(
                pending.id(), pending.propertyId(), false, "Alerta CRITICAL activa en medidor de agua", Instant.now());

        Invoice compensated = billingService.handleMeterRejected(reply);

        assertEquals(InvoiceStatus.COMPENSATED, compensated.status());
        assertEquals("Alerta CRITICAL activa en medidor de agua", compensated.compensationReason());
        verify(invoiceRepository).save(any(Invoice.class));
    }

    @Test
    void markInvoicePaidShouldRejectCompensatedInvoice() {
        Invoice compensated = sampleInvoice(InvoiceStatus.COMPENSATED);
        when(invoiceRepository.findById(compensated.id())).thenReturn(Optional.of(compensated));

        var ex = assertThrows(BillingException.class, () -> billingService.markInvoicePaid(compensated.id()));
        assertEquals("INVALID_STATE_TRANSITION", ex.getCode());
    }

    private Invoice sampleInvoice(InvoiceStatus status) {
        Instant now = Instant.now();
        return new Invoice(
                UUID.randomUUID(),
                UUID.randomUUID(),
                "landlord-1",
                new BigDecimal("320.00"),
                "Servicios basicos",
                "meter-1",
                status,
                status == InvoiceStatus.COMPENSATED ? "Anomalia" : null,
                now,
                now
        );
    }
}
