package com.roomiesmart.billing.domain.port.out;

import com.roomiesmart.billing.domain.model.Invoice;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InvoiceRepositoryPort {

    Invoice save(Invoice invoice);

    Optional<Invoice> findById(UUID id);

    List<Invoice> findAll();

    List<Invoice> findByPropertyId(UUID propertyId);
}
