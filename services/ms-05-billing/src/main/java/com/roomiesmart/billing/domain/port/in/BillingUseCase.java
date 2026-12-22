package com.roomiesmart.billing.domain.port.in;

import com.roomiesmart.billing.domain.model.Invoice;
import com.roomiesmart.billing.domain.model.SagaEvents.MeterValidationReplyEvent;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface BillingUseCase {

    Invoice createInvoice(
            UUID propertyId,
            String userId,
            BigDecimal amount,
            String description,
            String meterReadingId
    );

    List<Invoice> getAllInvoices();

    Invoice getInvoiceById(UUID id);

    List<Invoice> getInvoicesByProperty(UUID propertyId);

    Invoice markInvoicePaid(UUID id);

    Invoice handleMeterConfirmed(MeterValidationReplyEvent reply);

    Invoice handleMeterRejected(MeterValidationReplyEvent reply);
}
