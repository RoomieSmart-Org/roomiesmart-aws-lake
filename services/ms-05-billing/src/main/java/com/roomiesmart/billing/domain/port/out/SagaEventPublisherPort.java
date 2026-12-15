package com.roomiesmart.billing.domain.port.out;

import com.roomiesmart.billing.domain.model.SagaEvents.InvoiceCreatedEvent;

public interface SagaEventPublisherPort {

    void publishInvoiceCreated(InvoiceCreatedEvent event);
}
