package com.roomiesmart.billing.infrastructure.adapter.out.persistence;

import com.roomiesmart.billing.domain.model.Invoice;
import com.roomiesmart.billing.domain.port.out.InvoiceRepositoryPort;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class JpaInvoiceRepositoryAdapter implements InvoiceRepositoryPort {

    private final SpringDataInvoiceRepository repository;

    public JpaInvoiceRepositoryAdapter(SpringDataInvoiceRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional
    public Invoice save(Invoice invoice) {
        InvoiceJpaEntity saved = repository.save(toEntity(invoice));
        return toDomain(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Invoice> findById(UUID id) {
        return repository.findById(id).map(this::toDomain);
    }

    @Override
    @Transactional(readOnly = true)
    public List<Invoice> findAll() {
        return repository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toDomain)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<Invoice> findByPropertyId(UUID propertyId) {
        return repository.findByPropertyIdOrderByCreatedAtDesc(propertyId).stream()
                .map(this::toDomain)
                .toList();
    }

    private InvoiceJpaEntity toEntity(Invoice invoice) {
        return new InvoiceJpaEntity(
                invoice.id(),
                invoice.propertyId(),
                invoice.userId(),
                invoice.amount(),
                invoice.description(),
                invoice.meterReadingId(),
                invoice.status(),
                invoice.compensationReason(),
                invoice.createdAt(),
                invoice.updatedAt()
        );
    }

    private Invoice toDomain(InvoiceJpaEntity entity) {
        return new Invoice(
                entity.getId(),
                entity.getPropertyId(),
                entity.getUserId(),
                entity.getAmount(),
                entity.getDescription(),
                entity.getMeterReadingId(),
                entity.getStatus(),
                entity.getCompensationReason(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
