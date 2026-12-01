package com.roomiesmart.property.infrastructure.adapter.in.rest;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.AuthenticatedUser;
import com.roomiesmart.property.domain.model.Property;
import com.roomiesmart.property.domain.port.in.PropertyUseCase;
import com.roomiesmart.property.infrastructure.adapter.in.rest.dto.CreatePropertyRequest;
import com.roomiesmart.property.infrastructure.adapter.in.rest.dto.PropertyResponse;
import com.roomiesmart.property.infrastructure.adapter.in.rest.dto.UpdatePropertyRequest;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/properties")
public class PropertyController {

    private final PropertyUseCase propertyUseCase;

    public PropertyController(PropertyUseCase propertyUseCase) {
        this.propertyUseCase = propertyUseCase;
    }

    @GetMapping
    public ResponseEntity<List<PropertyResponse>> list(
            @RequestParam(required = false) String city,
            @RequestParam(required = false) BigDecimal maxPrice) {
        List<PropertyResponse> responses = propertyUseCase.listProperties(city, maxPrice).stream()
                .map(PropertyResponse::fromDomain)
                .toList();
        return ResponseEntity.ok(responses);
    }

    @GetMapping("/{id}")
    public ResponseEntity<PropertyResponse> getById(@PathVariable UUID id) {
        Property property = propertyUseCase.getPropertyById(id);
        return ResponseEntity.ok(PropertyResponse.fromDomain(property));
    }

    @PostMapping
    public ResponseEntity<PropertyResponse> create(
            @Valid @RequestBody CreatePropertyRequest request,
            @AuthenticationPrincipal AuthenticatedUser user) {
        String ownerId = requirePropertyManagerUserId(user);
        Property created = propertyUseCase.createProperty(
                request.title(),
                request.description(),
                request.price(),
                request.city(),
                request.address(),
                request.rooms(),
                request.available(),
                ownerId
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(PropertyResponse.fromDomain(created));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PropertyResponse> update(
            @PathVariable UUID id,
            @Valid @RequestBody UpdatePropertyRequest request,
            @AuthenticationPrincipal AuthenticatedUser user) {
        String requesterId = requirePropertyManagerUserId(user);
        Property updated = propertyUseCase.updateProperty(
                id,
                request.title(),
                request.description(),
                request.price(),
                request.city(),
                request.address(),
                request.rooms(),
                request.available(),
                requesterId
        );
        return ResponseEntity.ok(PropertyResponse.fromDomain(updated));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthenticatedUser user) {
        String requesterId = requirePropertyManagerUserId(user);
        propertyUseCase.deleteProperty(id, requesterId);
        return ResponseEntity.noContent().build();
    }

    private String requirePropertyManagerUserId(AuthenticatedUser user) {
        if (user == null || user.userId() == null || user.userId().isBlank()) {
            throw PropertyException.unauthorized("Token Bearer valido requerido.");
        }
        String role = user.role() != null ? user.role().trim() : "";
        if (!"LANDLORD".equalsIgnoreCase(role) && !"ADMIN".equalsIgnoreCase(role)) {
            throw PropertyException.forbidden("Solo los propietarios pueden publicar o administrar propiedades.");
        }
        return user.userId();
    }
}
