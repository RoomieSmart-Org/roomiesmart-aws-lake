package com.roomiesmart.property.application.service;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.Property;
import com.roomiesmart.property.domain.port.in.PropertyUseCase;
import com.roomiesmart.property.domain.port.out.PropertyRepositoryPort;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public class PropertyService implements PropertyUseCase {

    private final PropertyRepositoryPort propertyRepository;

    public PropertyService(PropertyRepositoryPort propertyRepository) {
        this.propertyRepository = propertyRepository;
    }

    @Override
    public List<Property> listProperties(String city, BigDecimal maxPrice) {
        String normalizedCity = (city != null && !city.isBlank()) ? city.trim() : null;
        if (maxPrice != null && maxPrice.compareTo(BigDecimal.ZERO) < 0) {
            throw PropertyException.invalidData("El precio maximo no puede ser negativo.");
        }
        return propertyRepository.findAllFiltered(normalizedCity, maxPrice);
    }

    @Override
    public Property getPropertyById(UUID id) {
        if (id == null) {
            throw PropertyException.invalidData("El id de la propiedad es obligatorio.");
        }
        return propertyRepository.findById(id)
                .orElseThrow(() -> PropertyException.notFound(id));
    }

    @Override
    public Property createProperty(
            String title,
            String description,
            BigDecimal price,
            String city,
            String address,
            int rooms,
            Boolean available,
            String ownerId) {
        validateOwner(ownerId);
        validatePropertyFields(title, price, city, address, rooms);

        Property property = new Property(
                UUID.randomUUID(),
                title.trim(),
                description != null ? description.trim() : "",
                price,
                city.trim(),
                address.trim(),
                rooms,
                ownerId.trim(),
                available != null ? available : true,
                Instant.now()
        );

        return propertyRepository.save(property);
    }

    @Override
    public Property updateProperty(
            UUID id,
            String title,
            String description,
            BigDecimal price,
            String city,
            String address,
            int rooms,
            Boolean available,
            String requesterId) {
        validateOwner(requesterId);
        validatePropertyFields(title, price, city, address, rooms);

        Property existing = getPropertyById(id);
        if (!existing.ownerId().equals(requesterId.trim())) {
            throw PropertyException.forbidden("Solo el propietario puede modificar esta propiedad.");
        }

        Property updated = new Property(
                existing.id(),
                title.trim(),
                description != null ? description.trim() : "",
                price,
                city.trim(),
                address.trim(),
                rooms,
                existing.ownerId(),
                available != null ? available : existing.available(),
                existing.createdAt()
        );

        return propertyRepository.save(updated);
    }

    @Override
    public void deleteProperty(UUID id, String requesterId) {
        validateOwner(requesterId);

        Property existing = getPropertyById(id);
        if (!existing.ownerId().equals(requesterId.trim())) {
            throw PropertyException.forbidden("Solo el propietario puede eliminar esta propiedad.");
        }

        propertyRepository.deleteById(id);
    }

    private void validateOwner(String ownerId) {
        if (ownerId == null || ownerId.isBlank()) {
            throw PropertyException.unauthorized("Usuario autenticado requerido.");
        }
    }

    private void validatePropertyFields(
            String title,
            BigDecimal price,
            String city,
            String address,
            int rooms) {
        if (title == null || title.isBlank()) {
            throw PropertyException.invalidData("El titulo es obligatorio.");
        }
        if (price == null || price.compareTo(BigDecimal.ZERO) <= 0) {
            throw PropertyException.invalidData("El precio debe ser mayor a cero.");
        }
        if (city == null || city.isBlank()) {
            throw PropertyException.invalidData("La ciudad es obligatoria.");
        }
        if (address == null || address.isBlank()) {
            throw PropertyException.invalidData("La direccion es obligatoria.");
        }
        if (rooms < 1) {
            throw PropertyException.invalidData("La cantidad de habitaciones debe ser al menos 1.");
        }
    }
}
