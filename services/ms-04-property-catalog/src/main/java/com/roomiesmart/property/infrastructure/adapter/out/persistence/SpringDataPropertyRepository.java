package com.roomiesmart.property.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataPropertyRepository extends JpaRepository<PropertyJpaEntity, UUID> {

    List<PropertyJpaEntity> findAllByOrderByCreatedAtDesc();

    List<PropertyJpaEntity> findByCityContainingIgnoreCaseOrderByCreatedAtDesc(String city);

    List<PropertyJpaEntity> findByPriceLessThanEqualOrderByCreatedAtDesc(BigDecimal maxPrice);

    List<PropertyJpaEntity> findByCityContainingIgnoreCaseAndPriceLessThanEqualOrderByCreatedAtDesc(
            String city,
            BigDecimal maxPrice
    );
}
