package com.roomiesmart.iot.domain.port.in;

import com.roomiesmart.iot.domain.model.BillingInvoiceCreatedEvent;
import com.roomiesmart.iot.domain.model.MeterValidationResultEvent;

public interface BillingSagaParticipantUseCase {

    MeterValidationResultEvent validateInvoiceForSaga(BillingInvoiceCreatedEvent event);
}
