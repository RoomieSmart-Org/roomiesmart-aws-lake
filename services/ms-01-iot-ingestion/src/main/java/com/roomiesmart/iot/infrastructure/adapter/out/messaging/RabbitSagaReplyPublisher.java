package com.roomiesmart.iot.infrastructure.adapter.out.messaging;

import com.roomiesmart.iot.domain.model.MeterValidationResultEvent;
import com.roomiesmart.iot.domain.port.out.SagaReplyPublisherPort;
import com.roomiesmart.iot.infrastructure.config.RabbitMqConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

@Component
public class RabbitSagaReplyPublisher implements SagaReplyPublisherPort {

    private static final Logger log = LoggerFactory.getLogger(RabbitSagaReplyPublisher.class);

    private final RabbitTemplate rabbitTemplate;

    public RabbitSagaReplyPublisher(RabbitTemplate rabbitTemplate) {
        this.rabbitTemplate = rabbitTemplate;
    }

    @Override
    public void publishMeterConfirmed(MeterValidationResultEvent event) {
        log.info("Publishing Saga reply [{}] for invoiceId={}",
                RabbitMqConfig.METER_CONFIRMED_ROUTING_KEY, event.invoiceId());
        rabbitTemplate.convertAndSend(
                RabbitMqConfig.SAGA_EXCHANGE,
                RabbitMqConfig.METER_CONFIRMED_ROUTING_KEY,
                event
        );
    }

    @Override
    public void publishMeterRejected(MeterValidationResultEvent event) {
        log.info("Publishing Saga reply [{}] for invoiceId={} reason={}",
                RabbitMqConfig.METER_REJECTED_ROUTING_KEY, event.invoiceId(), event.reason());
        rabbitTemplate.convertAndSend(
                RabbitMqConfig.SAGA_EXCHANGE,
                RabbitMqConfig.METER_REJECTED_ROUTING_KEY,
                event
        );
    }
}
