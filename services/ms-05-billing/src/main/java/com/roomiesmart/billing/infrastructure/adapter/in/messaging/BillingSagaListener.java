package com.roomiesmart.billing.infrastructure.adapter.in.messaging;

import com.roomiesmart.billing.domain.model.SagaEvents.MeterValidationReplyEvent;
import com.roomiesmart.billing.domain.port.in.BillingUseCase;
import com.roomiesmart.billing.infrastructure.config.RabbitMqConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

@Component
public class BillingSagaListener {

    private static final Logger log = LoggerFactory.getLogger(BillingSagaListener.class);

    private final BillingUseCase billingUseCase;

    public BillingSagaListener(BillingUseCase billingUseCase) {
        this.billingUseCase = billingUseCase;
    }

    @RabbitListener(queues = RabbitMqConfig.METER_CONFIRMED_QUEUE)
    public void onMeterConfirmed(MeterValidationReplyEvent event) {
        log.info("Saga recibida iot.meter.confirmed para factura {}", event.invoiceId());
        billingUseCase.handleMeterConfirmed(event);
    }

    @RabbitListener(queues = RabbitMqConfig.METER_REJECTED_QUEUE)
    public void onMeterRejected(MeterValidationReplyEvent event) {
        log.warn("Saga recibida iot.meter.rejected para factura {}: {}", event.invoiceId(), event.reason());
        billingUseCase.handleMeterRejected(event);
    }
}
