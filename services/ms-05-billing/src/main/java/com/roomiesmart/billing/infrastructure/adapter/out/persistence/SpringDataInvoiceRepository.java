package com.roomiesmart.billing.infrastructure.adapter.out.persistence;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SpringDataInvoiceRepository extends JpaRepository<InvoiceJpaEntity, UUID> {

    List<InvoiceJpaEntity> findAllByOrderByCreatedAtDesc();

    List<InvoiceJpaEntity> findByPropertyIdOrderByCreatedAtDesc(UUID propertyId);
}
