package com.roomiesmart.property.domain.model;

public record AuthenticatedUser(
        String userId,
        String email,
        String role
) {
}
