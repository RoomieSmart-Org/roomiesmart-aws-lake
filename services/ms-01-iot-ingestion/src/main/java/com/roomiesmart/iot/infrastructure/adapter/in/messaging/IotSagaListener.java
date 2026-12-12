package com.roomiesmart.iot.infrastructure.adapter.in.messaging;

import com.roomiesmart.iot.domain.model.BillingInvoiceCreatedEvent;
import com.roomiesmart.iot.domain.model.MeterValidationResultEvent;
import com.roomiesmart.iot.domain.port.in.BillingSagaParticipantUseCase;
import com.roomiesmart.iot.infrastructure.config.RabbitMqConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

@Component
public class IotSagaListener {

    private static final Logger log = LoggerFactory.getLogger(IotSagaListener.class);

    private final BillingSagaParticipantUseCase sagaParticipantUseCase;

    public IotSagaListener(BillingSagaParticipantUseCase sagaParticipantUseCase) {
        this.sagaParticipantUseCase = sagaParticipantUseCase;
    }

    @RabbitListener(queues = RabbitMqConfig.BILLING_INVOICE_CREATED_QUEUE)
    public void onInvoiceCreated(BillingInvoiceCreatedEvent event) {
        log.info("Saga event received [billing.invoice.created] for invoiceId={} propertyId={} amount={}",
                event.invoiceId(), event.propertyId(), event.amount());
        MeterValidationResultEvent result = sagaParticipantUseCase.validateInvoiceForSaga(event);
        log.info("Saga validation finished for invoiceId={} confirmed={} reason={}",
                result.invoiceId(), result.confirmed(), result.reason());
    }
}
