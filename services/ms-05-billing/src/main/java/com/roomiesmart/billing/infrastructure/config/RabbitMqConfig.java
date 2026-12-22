package com.roomiesmart.billing.infrastructure.config;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.DirectExchange;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RabbitMqConfig {

    public static final String SAGA_EXCHANGE = "roomiesmart.saga.exchange";
    public static final String SAGA_DLX = "roomiesmart.saga.dlx";
    public static final String BILLING_DLQ = "billing.saga.dlq";
    public static final String BILLING_DLQ_ROUTING_KEY = "billing.saga.dead";

    public static final String INVOICE_CREATED_ROUTING_KEY = "billing.invoice.created";
    public static final String METER_CONFIRMED_ROUTING_KEY = "iot.meter.confirmed";
    public static final String METER_REJECTED_ROUTING_KEY = "iot.meter.rejected";

    public static final String METER_CONFIRMED_QUEUE = "billing.meter.confirmed.queue";
    public static final String METER_REJECTED_QUEUE = "billing.meter.rejected.queue";

    @Bean
    public TopicExchange sagaExchange() {
        return new TopicExchange(SAGA_EXCHANGE, true, false);
    }

    @Bean
    public DirectExchange sagaDeadLetterExchange() {
        return new DirectExchange(SAGA_DLX, true, false);
    }

    @Bean
    public Queue billingDeadLetterQueue() {
        return QueueBuilder.durable(BILLING_DLQ).build();
    }

    @Bean
    public Binding billingDlqBinding(Queue billingDeadLetterQueue, DirectExchange sagaDeadLetterExchange) {
        return BindingBuilder.bind(billingDeadLetterQueue)
                .to(sagaDeadLetterExchange)
                .with(BILLING_DLQ_ROUTING_KEY);
    }

    @Bean
    public Queue meterConfirmedQueue() {
        return QueueBuilder.durable(METER_CONFIRMED_QUEUE)
                .withArgument("x-dead-letter-exchange", SAGA_DLX)
                .withArgument("x-dead-letter-routing-key", BILLING_DLQ_ROUTING_KEY)
                .build();
    }

    @Bean
    public Queue meterRejectedQueue() {
        return QueueBuilder.durable(METER_REJECTED_QUEUE)
                .withArgument("x-dead-letter-exchange", SAGA_DLX)
                .withArgument("x-dead-letter-routing-key", BILLING_DLQ_ROUTING_KEY)
                .build();
    }

    @Bean
    public Binding meterConfirmedBinding(Queue meterConfirmedQueue, TopicExchange sagaExchange) {
        return BindingBuilder.bind(meterConfirmedQueue)
                .to(sagaExchange)
                .with(METER_CONFIRMED_ROUTING_KEY);
    }

    @Bean
    public Binding meterRejectedBinding(Queue meterRejectedQueue, TopicExchange sagaExchange) {
        return BindingBuilder.bind(meterRejectedQueue)
                .to(sagaExchange)
                .with(METER_REJECTED_ROUTING_KEY);
    }

    @Bean
    public MessageConverter jacksonMessageConverter() {
        return new Jackson2JsonMessageConverter();
    }
}
