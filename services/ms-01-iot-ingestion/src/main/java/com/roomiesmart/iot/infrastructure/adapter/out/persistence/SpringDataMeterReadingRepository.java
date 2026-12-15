package com.roomiesmart.iot.infrastructure.adapter.out.persistence;

import com.roomiesmart.iot.domain.model.AlertLevel;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataMeterReadingRepository extends JpaRepository<MeterReadingJpaEntity, UUID> {

    List<MeterReadingJpaEntity> findByPropertyIdOrderByRecordedAtDesc(UUID propertyId);

    List<MeterReadingJpaEntity> findByAlertLevelInOrderByRecordedAtDesc(Collection<AlertLevel> alertLevels);

    boolean existsByPropertyIdAndAlertLevelAndRecordedAtAfter(
            UUID propertyId,
            AlertLevel alertLevel,
            Instant recordedAt
    );
}
