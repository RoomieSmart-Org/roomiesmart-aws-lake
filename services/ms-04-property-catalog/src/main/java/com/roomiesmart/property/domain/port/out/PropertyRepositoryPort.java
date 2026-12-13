package com.roomiesmart.property.domain.port.out;

import com.roomiesmart.property.domain.model.Property;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PropertyRepositoryPort {

    Property save(Property property);

    Optional<Property> findById(UUID id);

    List<Property> findAllFiltered(String city, BigDecimal maxPrice);

    void deleteById(UUID id);
}
