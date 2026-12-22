package com.roomiesmart.billing.domain.port.out;

import com.roomiesmart.billing.domain.model.SagaEvents.PropertyValidationResult;
import java.util.UUID;

public interface PropertyValidationPort {

    PropertyValidationResult validateProperty(UUID propertyId);
}
