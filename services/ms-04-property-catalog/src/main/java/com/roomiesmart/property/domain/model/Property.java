package com.roomiesmart.property.domain.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record Property(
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
}
