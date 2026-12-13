package com.roomiesmart.property.application.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.Property;
import com.roomiesmart.property.domain.port.out.PropertyRepositoryPort;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PropertyServiceTest {

    @Mock
    private PropertyRepositoryPort propertyRepository;

    private PropertyService propertyService;

    @BeforeEach
    void setUp() {
        propertyService = new PropertyService(propertyRepository);
    }

    @Test
    void listPropertiesShouldNormalizeCityAndDelegateToRepository() {
        Property prop = sampleProperty("owner-1");
        when(propertyRepository.findAllFiltered("Bogota", new BigDecimal("1500.00"))).thenReturn(List.of(prop));

        List<Property> result = propertyService.listProperties("  Bogota  ", new BigDecimal("1500.00"));

        assertEquals(1, result.size());
        assertEquals(prop.id(), result.get(0).id());
        verify(propertyRepository).findAllFiltered("Bogota", new BigDecimal("1500.00"));
    }

    @Test
    void listPropertiesShouldConvertBlankCityToNull() {
        when(propertyRepository.findAllFiltered(null, null)).thenReturn(List.of());

        List<Property> result = propertyService.listProperties("   ", null);

        assertTrue(result.isEmpty());
        verify(propertyRepository).findAllFiltered(null, null);
    }

    @Test
    void listPropertiesShouldRejectNegativeMaxPrice() {
        var ex = assertThrows(PropertyException.class, () ->
                propertyService.listProperties("Bogota", new BigDecimal("-10")));

        assertEquals("INVALID_PROPERTY_DATA", ex.getCode());
        verify(propertyRepository, never()).findAllFiltered(any(), any());
    }

    @Test
    void getPropertyByIdShouldReturnPropertyWhenFound() {
        Property prop = sampleProperty("owner-1");
        when(propertyRepository.findById(prop.id())).thenReturn(Optional.of(prop));

        Property found = propertyService.getPropertyById(prop.id());

        assertEquals(prop.id(), found.id());
        assertEquals("Apartamento Chapinero", found.title());
    }

    @Test
    void getPropertyByIdShouldThrowWhenNotFound() {
        UUID id = UUID.randomUUID();
        when(propertyRepository.findById(id)).thenReturn(Optional.empty());

        var ex = assertThrows(PropertyException.class, () -> propertyService.getPropertyById(id));

        assertEquals("PROPERTY_NOT_FOUND", ex.getCode());
    }

    @Test
    void createPropertyShouldPersistWithOwnerIdAndDefaultAvailableTrue() {
        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));

        Property created = propertyService.createProperty(
                "  Loft Moderno ",
                " Cerca al parque ",
                new BigDecimal("1200.50"),
                " Medellin ",
                " Cra 43A #1-50 ",
                2,
                null,
                "owner-42"
        );

        assertNotNull(created.id());
        assertEquals("Loft Moderno", created.title());
        assertEquals("Cerca al parque", created.description());
        assertEquals("Medellin", created.city());
        assertEquals("owner-42", created.ownerId());
        assertTrue(created.available());
        assertNotNull(created.createdAt());
        verify(propertyRepository).save(any(Property.class));
    }

    @Test
    void createPropertyShouldRejectInvalidPrice() {
        var ex = assertThrows(PropertyException.class, () ->
                propertyService.createProperty(
                        "Loft", "Desc", BigDecimal.ZERO, "Bogota", "Calle 10", 1, true, "owner-1"));

        assertEquals("INVALID_PROPERTY_DATA", ex.getCode());
        verify(propertyRepository, never()).save(any());
    }

    @Test
    void updatePropertyShouldSucceedForOwner() {
        Property existing = sampleProperty("owner-1");
        when(propertyRepository.findById(existing.id())).thenReturn(Optional.of(existing));
        when(propertyRepository.save(any(Property.class))).thenAnswer(inv -> inv.getArgument(0));

        Property updated = propertyService.updateProperty(
                existing.id(),
                "Titulo Actualizado",
                "Nueva descripcion",
                new BigDecimal("1400.00"),
                "Bogota",
                "Calle 60 #8-10",
                3,
                false,
                "owner-1"
        );

        assertEquals(existing.id(), updated.id());
        assertEquals("owner-1", updated.ownerId());
        assertEquals(existing.createdAt(), updated.createdAt());
        assertEquals("Titulo Actualizado", updated.title());
        assertEquals(3, updated.rooms());
        assertEquals(false, updated.available());
        verify(propertyRepository).save(any(Property.class));
    }

    @Test
    void updatePropertyShouldThrowForbiddenWhenRequesterIsNotOwner() {
        Property existing = sampleProperty("owner-1");
        when(propertyRepository.findById(existing.id())).thenReturn(Optional.of(existing));

        var ex = assertThrows(PropertyException.class, () ->
                propertyService.updateProperty(
                        existing.id(),
                        "Otro titulo",
                        "Desc",
                        new BigDecimal("1400.00"),
                        "Bogota",
                        "Calle 60 #8-10",
                        2,
                        true,
                        "other-user"
                ));

        assertEquals("FORBIDDEN_OPERATION", ex.getCode());
        verify(propertyRepository, never()).save(any());
    }

    @Test
    void deletePropertyShouldDeleteWhenRequesterIsOwner() {
        Property existing = sampleProperty("owner-1");
        when(propertyRepository.findById(existing.id())).thenReturn(Optional.of(existing));

        propertyService.deleteProperty(existing.id(), "owner-1");

        verify(propertyRepository).deleteById(existing.id());
    }

    @Test
    void deletePropertyShouldThrowForbiddenWhenRequesterIsNotOwner() {
        Property existing = sampleProperty("owner-1");
        when(propertyRepository.findById(existing.id())).thenReturn(Optional.of(existing));

        var ex = assertThrows(PropertyException.class, () ->
                propertyService.deleteProperty(existing.id(), "intruder-99"));

        assertEquals("FORBIDDEN_OPERATION", ex.getCode());
        verify(propertyRepository, never()).deleteById(any());
    }

    private Property sampleProperty(String ownerId) {
        return new Property(
                UUID.randomUUID(),
                "Apartamento Chapinero",
                "Amoblado con buena luz",
                new BigDecimal("1250.00"),
                "Bogota",
                "Calle 53 #7-20",
                2,
                ownerId,
                true,
                Instant.parse("2026-01-10T12:00:00Z")
        );
    }
}
