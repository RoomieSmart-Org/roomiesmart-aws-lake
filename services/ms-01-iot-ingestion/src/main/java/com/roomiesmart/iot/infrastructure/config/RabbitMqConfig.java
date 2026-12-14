package com.roomiesmart.iot.infrastructure.config;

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
    public static final String IOT_DLQ = "iot.saga.dlq";
    public static final String IOT_DLQ_ROUTING_KEY = "iot.saga.dead";

    public static final String INVOICE_CREATED_ROUTING_KEY = "billing.invoice.created";
    public static final String METER_CONFIRMED_ROUTING_KEY = "iot.meter.confirmed";
    public static final String METER_REJECTED_ROUTING_KEY = "iot.meter.rejected";

    public static final String BILLING_INVOICE_CREATED_QUEUE = "iot.billing.invoice.created.queue";

    @Bean
    public TopicExchange sagaExchange() {
        return new TopicExchange(SAGA_EXCHANGE, true, false);
    }

    @Bean
    public DirectExchange sagaDeadLetterExchange() {
        return new DirectExchange(SAGA_DLX, true, false);
    }

    @Bean
    public Queue iotDeadLetterQueue() {
        return QueueBuilder.durable(IOT_DLQ).build();
    }

    @Bean
    public Binding iotDlqBinding(Queue iotDeadLetterQueue, DirectExchange sagaDeadLetterExchange) {
        return BindingBuilder.bind(iotDeadLetterQueue)
                .to(sagaDeadLetterExchange)
                .with(IOT_DLQ_ROUTING_KEY);
    }

    @Bean
    public Queue billingInvoiceCreatedQueue() {
        return QueueBuilder.durable(BILLING_INVOICE_CREATED_QUEUE)
                .withArgument("x-dead-letter-exchange", SAGA_DLX)
                .withArgument("x-dead-letter-routing-key", IOT_DLQ_ROUTING_KEY)
                .build();
    }

    @Bean
    public Binding billingInvoiceCreatedBinding(Queue billingInvoiceCreatedQueue, TopicExchange sagaExchange) {
        return BindingBuilder.bind(billingInvoiceCreatedQueue)
                .to(sagaExchange)
                .with(INVOICE_CREATED_ROUTING_KEY);
    }

    @Bean
    public MessageConverter jacksonMessageConverter() {
        return new Jackson2JsonMessageConverter();
    }
}
