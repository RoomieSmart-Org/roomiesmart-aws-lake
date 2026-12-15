package com.roomiesmart.billing.application.service;

import com.roomiesmart.billing.domain.exception.BillingException;
import com.roomiesmart.billing.domain.model.Invoice;
import com.roomiesmart.billing.domain.model.InvoiceStatus;
import com.roomiesmart.billing.domain.model.SagaEvents.InvoiceCreatedEvent;
import com.roomiesmart.billing.domain.model.SagaEvents.MeterValidationReplyEvent;
import com.roomiesmart.billing.domain.model.SagaEvents.PropertyValidationResult;
import com.roomiesmart.billing.domain.port.in.BillingUseCase;
import com.roomiesmart.billing.domain.port.out.InvoiceRepositoryPort;
import com.roomiesmart.billing.domain.port.out.PropertyValidationPort;
import com.roomiesmart.billing.domain.port.out.SagaEventPublisherPort;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class BillingService implements BillingUseCase {

    private final InvoiceRepositoryPort invoiceRepository;
    private final PropertyValidationPort propertyValidationPort;
    private final SagaEventPublisherPort sagaEventPublisher;

    public BillingService(
            InvoiceRepositoryPort invoiceRepository,
            PropertyValidationPort propertyValidationPort,
            SagaEventPublisherPort sagaEventPublisher) {
        this.invoiceRepository = invoiceRepository;
        this.propertyValidationPort = propertyValidationPort;
        this.sagaEventPublisher = sagaEventPublisher;
    }

    @Override
    public Invoice createInvoice(
            UUID propertyId,
            String userId,
            BigDecimal amount,
            String description,
            String meterReadingId) {
        if (propertyId == null) {
            throw BillingException.invalidData("El propertyId es obligatorio.");
        }
        if (userId == null || userId.isBlank()) {
            throw BillingException.unauthorized("Se requiere un usuario autenticado.");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw BillingException.invalidData("El monto de la factura debe ser mayor a cero.");
        }

        PropertyValidationResult validation = propertyValidationPort.validateProperty(propertyId);
        if (validation == null || !validation.exists()) {
            throw BillingException.propertyNotFound(propertyId);
        }

        Instant now = Instant.now();
        String normalizedDesc = (description != null && !description.isBlank())
                ? description.trim()
                : (validation.title() != null ? "Factura de servicios - " + validation.title() : "Factura de servicios");

        Invoice pendingInvoice = new Invoice(
                UUID.randomUUID(),
                propertyId,
                userId.trim(),
                amount,
                normalizedDesc,
                meterReadingId != null ? meterReadingId.trim() : null,
                InvoiceStatus.PENDING,
                null,
                now,
                now
        );

        Invoice saved = invoiceRepository.save(pendingInvoice);

        sagaEventPublisher.publishInvoiceCreated(new InvoiceCreatedEvent(
                saved.id(),
                saved.propertyId(),
                saved.userId(),
                saved.amount(),
                saved.meterReadingId(),
                now
        ));

        return saved;
    }

    @Override
    public List<Invoice> getAllInvoices() {
        return invoiceRepository.findAll();
    }

    @Override
    public Invoice getInvoiceById(UUID id) {
        if (id == null) {
            throw BillingException.invalidData("El id de la factura es obligatorio.");
        }
        return invoiceRepository.findById(id)
                .orElseThrow(() -> BillingException.invoiceNotFound(id));
    }

    @Override
    public List<Invoice> getInvoicesByProperty(UUID propertyId) {
        if (propertyId == null) {
            throw BillingException.invalidData("El propertyId es obligatorio.");
        }
        return invoiceRepository.findByPropertyId(propertyId);
    }

    @Override
    public Invoice markInvoicePaid(UUID id) {
        Invoice existing = getInvoiceById(id);
        if (existing.status() == InvoiceStatus.COMPENSATED) {
            throw BillingException.invalidState("No se puede pagar una factura compensada/anulada.");
        }
        if (existing.status() == InvoiceStatus.PAID) {
            return existing;
        }
        Invoice paid = existing.withStatus(InvoiceStatus.PAID, existing.compensationReason(), Instant.now());
        return invoiceRepository.save(paid);
    }

    @Override
    public Invoice handleMeterConfirmed(MeterValidationReplyEvent reply) {
        if (reply == null || reply.invoiceId() == null) {
            throw BillingException.invalidData("Evento Saga invalido: falta invoiceId.");
        }
        Invoice existing = getInvoiceById(reply.invoiceId());
        if (existing.status() != InvoiceStatus.PENDING) {
            return existing;
        }
        Invoice confirmed = existing.withStatus(InvoiceStatus.CONFIRMED, null, Instant.now());
        return invoiceRepository.save(confirmed);
    }

    @Override
    public Invoice handleMeterRejected(MeterValidationReplyEvent reply) {
        if (reply == null || reply.invoiceId() == null) {
            throw BillingException.invalidData("Evento Saga invalido: falta invoiceId.");
        }
        Invoice existing = getInvoiceById(reply.invoiceId());
        if (existing.status() == InvoiceStatus.COMPENSATED) {
            return existing;
        }
        String reason = (reply.reason() != null && !reply.reason().isBlank())
                ? reply.reason().trim()
                : "Compensacion Saga: lectura de medidor rechazada por ms-01-iot-ingestion.";
        Invoice compensated = existing.withStatus(InvoiceStatus.COMPENSATED, reason, Instant.now());
        return invoiceRepository.save(compensated);
    }
}
