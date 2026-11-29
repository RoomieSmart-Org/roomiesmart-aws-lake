package com.roomiesmart.property.domain.port.in;

import com.roomiesmart.property.domain.model.Property;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface PropertyUseCase {

    List<Property> listProperties(String city, BigDecimal maxPrice);

    Property getPropertyById(UUID id);

    Property createProperty(
            String title,
            String description,
            BigDecimal price,
            String city,
            String address,
            int rooms,
            Boolean available,
            String ownerId
    );

    Property updateProperty(
            UUID id,
            String title,
            String description,
            BigDecimal price,
            String city,
            String address,
            int rooms,
            Boolean available,
            String requesterId
    );

    void deleteProperty(UUID id, String requesterId);
}
