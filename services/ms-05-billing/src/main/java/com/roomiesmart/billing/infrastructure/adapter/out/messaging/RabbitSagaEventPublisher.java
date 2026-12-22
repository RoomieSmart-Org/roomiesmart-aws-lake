package com.roomiesmart.billing.infrastructure.adapter.out.messaging;

import com.roomiesmart.billing.domain.model.SagaEvents.InvoiceCreatedEvent;
import com.roomiesmart.billing.domain.port.out.SagaEventPublisherPort;
import com.roomiesmart.billing.infrastructure.config.RabbitMqConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

@Component
public class RabbitSagaEventPublisher implements SagaEventPublisherPort {

    private static final Logger log = LoggerFactory.getLogger(RabbitSagaEventPublisher.class);

    private final RabbitTemplate rabbitTemplate;

    public RabbitSagaEventPublisher(RabbitTemplate rabbitTemplate) {
        this.rabbitTemplate = rabbitTemplate;
    }

    @Override
    public void publishInvoiceCreated(InvoiceCreatedEvent event) {
        log.info("Publicando evento Saga {} para factura {} (propiedad {})",
                RabbitMqConfig.INVOICE_CREATED_ROUTING_KEY, event.invoiceId(), event.propertyId());
        rabbitTemplate.convertAndSend(
                RabbitMqConfig.SAGA_EXCHANGE,
                RabbitMqConfig.INVOICE_CREATED_ROUTING_KEY,
                event
        );
    }
}
