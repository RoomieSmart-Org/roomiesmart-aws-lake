package com.roomiesmart.iot.infrastructure.adapter.in.web;

import com.roomiesmart.iot.domain.model.MeterReading;
import com.roomiesmart.iot.domain.model.MeterType;
import com.roomiesmart.iot.domain.port.in.IotIngestionUseCase;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/iot")
public class IotReadingController {

    private final IotIngestionUseCase iotIngestionUseCase;

    public IotReadingController(IotIngestionUseCase iotIngestionUseCase) {
        this.iotIngestionUseCase = iotIngestionUseCase;
    }

    @GetMapping("/ping")
    public Map<String, String> ping() {
        return Map.of("service", "ms-01-iot-ingestion", "status", "UP");
    }

    @PostMapping("/readings")
    public ResponseEntity<MeterReading> ingestReading(@Valid @RequestBody IngestReadingRequest request) {
        MeterReading saved = iotIngestionUseCase.ingestReading(new IotIngestionUseCase.IngestReadingCommand(
                request.propertyId(),
                request.deviceId(),
                request.meterType(),
                request.value(),
                request.unit(),
                request.recordedAt()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @GetMapping("/readings/property/{propertyId}")
    public ResponseEntity<List<MeterReading>> getReadingsByProperty(@PathVariable UUID propertyId) {
        return ResponseEntity.ok(iotIngestionUseCase.getReadingsByProperty(propertyId));
    }

    @GetMapping("/alerts")
    public ResponseEntity<List<MeterReading>> getAlerts() {
        return ResponseEntity.ok(iotIngestionUseCase.getAlerts());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleBadRequest(IllegalArgumentException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "error", "BAD_REQUEST",
                "message", ex.getMessage(),
                "timestamp", Instant.now().toString()
        ));
    }

    public record IngestReadingRequest(
            @NotNull UUID propertyId,
            @NotBlank String deviceId,
            @NotNull MeterType meterType,
            @NotNull BigDecimal value,
            String unit,
            Instant recordedAt
    ) {
    }
}
