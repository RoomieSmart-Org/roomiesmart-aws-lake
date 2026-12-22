package com.roomiesmart.iot.domain.port.in;

import com.roomiesmart.iot.domain.model.MeterReading;
import com.roomiesmart.iot.domain.model.MeterType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface IotIngestionUseCase {

    MeterReading ingestReading(IngestReadingCommand command);

    List<MeterReading> getReadingsByProperty(UUID propertyId);

    List<MeterReading> getAlerts();

    record IngestReadingCommand(
            UUID propertyId,
            String deviceId,
            MeterType meterType,
            BigDecimal value,
            String unit,
            Instant recordedAt
    ) {
    }
}
