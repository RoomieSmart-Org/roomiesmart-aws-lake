package com.roomiesmart.property.infrastructure.adapter.out.persistence;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.Property;
import com.roomiesmart.property.domain.port.out.PropertyRepositoryPort;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class JpaPropertyRepositoryAdapter implements PropertyRepositoryPort {

    private static final Logger log = LoggerFactory.getLogger(JpaPropertyRepositoryAdapter.class);

    private final SpringDataPropertyRepository repository;

    public JpaPropertyRepositoryAdapter(SpringDataPropertyRepository repository) {
        this.repository = repository;
    }

    @Override
    @CircuitBreaker(name = "propertyRepository", fallbackMethod = "fallbackSave")
    @Retry(name = "propertyRepository")
    public Property save(Property property) {
        PropertyJpaEntity saved = repository.save(toEntity(property));
        return toDomain(saved);
    }

    @Override
    @CircuitBreaker(name = "propertyRepository", fallbackMethod = "fallbackFindById")
    @Retry(name = "propertyRepository")
    public Optional<Property> findById(UUID id) {
        return repository.findById(id).map(this::toDomain);
    }

    @Override
    @CircuitBreaker(name = "propertyRepository", fallbackMethod = "fallbackFindAllFiltered")
    @Retry(name = "propertyRepository")
    public List<Property> findAllFiltered(String city, BigDecimal maxPrice) {
        List<PropertyJpaEntity> entities;
        if (city != null && maxPrice != null) {
            entities = repository.findByCityContainingIgnoreCaseAndPriceLessThanEqualOrderByCreatedAtDesc(city, maxPrice);
        } else if (city != null) {
            entities = repository.findByCityContainingIgnoreCaseOrderByCreatedAtDesc(city);
        } else if (maxPrice != null) {
            entities = repository.findByPriceLessThanEqualOrderByCreatedAtDesc(maxPrice);
        } else {
            entities = repository.findAllByOrderByCreatedAtDesc();
        }
        return entities.stream().map(this::toDomain).toList();
    }

    @Override
    @CircuitBreaker(name = "propertyRepository", fallbackMethod = "fallbackDeleteById")
    @Retry(name = "propertyRepository")
    public void deleteById(UUID id) {
        repository.deleteById(id);
    }

    private PropertyJpaEntity toEntity(Property property) {
        return new PropertyJpaEntity(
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

    private Property toDomain(PropertyJpaEntity entity) {
        return new Property(
                entity.getId(),
                entity.getTitle(),
                entity.getDescription(),
                entity.getPrice(),
                entity.getCity(),
                entity.getAddress(),
                entity.getRooms(),
                entity.getOwnerId(),
                entity.isAvailable(),
                entity.getCreatedAt()
        );
    }

    private Property fallbackSave(Property property, Throwable ex) {
        log.error("Error de base de datos al guardar propiedad {}: {}", property.id(), ex.getMessage());
        throw PropertyException.serviceUnavailable("El catalogo de propiedades no esta disponible temporalmente.");
    }

    private Optional<Property> fallbackFindById(UUID id, Throwable ex) {
        log.error("Error de base de datos al buscar propiedad {}: {}", id, ex.getMessage());
        throw PropertyException.serviceUnavailable("El catalogo de propiedades no esta disponible temporalmente.");
    }

    private List<Property> fallbackFindAllFiltered(String city, BigDecimal maxPrice, Throwable ex) {
        log.error("Error de base de datos al listar propiedades: {}", ex.getMessage());
        throw PropertyException.serviceUnavailable("El catalogo de propiedades no esta disponible temporalmente.");
    }

    private void fallbackDeleteById(UUID id, Throwable ex) {
        log.error("Error de base de datos al eliminar propiedad {}: {}", id, ex.getMessage());
        throw PropertyException.serviceUnavailable("El catalogo de propiedades no esta disponible temporalmente.");
    }
}
