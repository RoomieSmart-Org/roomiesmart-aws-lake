package com.roomiesmart.iot.domain.port.out;

import com.roomiesmart.iot.domain.model.MeterReading;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface MeterReadingRepositoryPort {

    MeterReading save(MeterReading reading);

    List<MeterReading> findByPropertyId(UUID propertyId);

    List<MeterReading> findAlerts();

    boolean existsCriticalAlertSince(UUID propertyId, Instant since);
}
