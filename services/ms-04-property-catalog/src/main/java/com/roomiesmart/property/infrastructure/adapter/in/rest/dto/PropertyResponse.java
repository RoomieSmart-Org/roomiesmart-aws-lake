package com.roomiesmart.property.infrastructure.adapter.in.rest.dto;

import com.roomiesmart.property.domain.model.Property;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record PropertyResponse(
        UUID id,
        String title,
        String description,
        BigDecimal price,
        String city,
        String address,
        int rooms,
        String ownerId,
        boolean available,
        Instant createdAt
) {

    public static PropertyResponse fromDomain(Property property) {
        return new PropertyResponse(
                property.id(),
                property.title(),
                property.description(),
                property.price(),
                property.city(),
                property.address(),
                property.rooms(),
                property.ownerId(),
                property.available(),
                property.createdAt()
        );
    }
}
