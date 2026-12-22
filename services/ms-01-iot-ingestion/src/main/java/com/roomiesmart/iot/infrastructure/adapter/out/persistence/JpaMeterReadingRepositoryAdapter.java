package com.roomiesmart.iot.infrastructure.adapter.out.persistence;

import com.roomiesmart.iot.domain.model.AlertLevel;
import com.roomiesmart.iot.domain.model.MeterReading;
import com.roomiesmart.iot.domain.port.out.MeterReadingRepositoryPort;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Repository;

@Repository
public class JpaMeterReadingRepositoryAdapter implements MeterReadingRepositoryPort {

    private final SpringDataMeterReadingRepository jpaRepository;

    public JpaMeterReadingRepositoryAdapter(SpringDataMeterReadingRepository jpaRepository) {
        this.jpaRepository = jpaRepository;
    }

    @Override
    public MeterReading save(MeterReading reading) {
        return jpaRepository.save(MeterReadingJpaEntity.fromDomain(reading)).toDomain();
    }

    @Override
    public List<MeterReading> findByPropertyId(UUID propertyId) {
        return jpaRepository.findByPropertyIdOrderByRecordedAtDesc(propertyId).stream()
                .map(MeterReadingJpaEntity::toDomain)
                .toList();
    }

    @Override
    public List<MeterReading> findAlerts() {
        return jpaRepository.findByAlertLevelInOrderByRecordedAtDesc(List.of(AlertLevel.WARNING, AlertLevel.CRITICAL))
                .stream()
                .map(MeterReadingJpaEntity::toDomain)
                .toList();
    }

    @Override
    public boolean existsCriticalAlertSince(UUID propertyId, Instant since) {
        return jpaRepository.existsByPropertyIdAndAlertLevelAndRecordedAtAfter(
                propertyId,
                AlertLevel.CRITICAL,
                since
        );
    }
}
