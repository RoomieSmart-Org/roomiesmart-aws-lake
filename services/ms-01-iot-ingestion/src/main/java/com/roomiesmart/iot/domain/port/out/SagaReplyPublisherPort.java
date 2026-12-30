package com.roomiesmart.iot.domain.port.out;

import com.roomiesmart.iot.domain.model.MeterValidationResultEvent;

public interface SagaReplyPublisherPort {

    void publishMeterConfirmed(MeterValidationResultEvent event);

    void publishMeterRejected(MeterValidationResultEvent event);
}
