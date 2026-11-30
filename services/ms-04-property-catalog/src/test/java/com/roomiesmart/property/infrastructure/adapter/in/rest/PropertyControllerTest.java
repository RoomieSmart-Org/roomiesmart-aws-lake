package com.roomiesmart.property.infrastructure.adapter.in.rest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.AuthenticatedUser;
import com.roomiesmart.property.domain.model.Property;
import com.roomiesmart.property.domain.port.in.PropertyUseCase;
import com.roomiesmart.property.infrastructure.adapter.in.rest.dto.CreatePropertyRequest;
import com.roomiesmart.property.infrastructure.adapter.in.rest.dto.PropertyResponse;
import com.roomiesmart.property.infrastructure.adapter.in.rest.dto.UpdatePropertyRequest;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

@ExtendWith(MockitoExtension.class)
class PropertyControllerTest {

    @Mock
    private PropertyUseCase propertyUseCase;

    private PropertyController controller;

    @BeforeEach
    void setUp() {
        controller = new PropertyController(propertyUseCase);
    }

    @Test
    void listShouldReturnOkWithProperties() {
        Property prop = sampleProperty("owner-1");
        when(propertyUseCase.listProperties("Bogota", new BigDecimal("2000"))).thenReturn(List.of(prop));

        ResponseEntity<List<PropertyResponse>> response = controller.list("Bogota", new BigDecimal("2000"));

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals(1, response.getBody().size());
        assertEquals(prop.id(), response.getBody().get(0).id());
    }

    @Test
    void createShouldExtractOwnerIdFromAuthenticatedPrincipal() {
        AuthenticatedUser user = new AuthenticatedUser("owner-99", "ana@roomiesmart.com", "LANDLORD");
        CreatePropertyRequest request = new CreatePropertyRequest(
                "Apartaestudio", "Luminoso", new BigDecimal("1300.00"),
                "Bogota", "Calle 85 #12-30", 1, true
        );
        Property created = sampleProperty("owner-99");
        when(propertyUseCase.createProperty(
                request.title(), request.description(), request.price(),
                request.city(), request.address(), request.rooms(), request.available(), "owner-99"))
                .thenReturn(created);

        ResponseEntity<PropertyResponse> response = controller.create(request, user);

        assertEquals(HttpStatus.CREATED, response.getStatusCode());
        assertNotNull(response.getBody());
        assertEquals("owner-99", response.getBody().ownerId());
    }

    @Test
    void createShouldThrowUnauthorizedWhenPrincipalMissing() {
        CreatePropertyRequest request = new CreatePropertyRequest(
                "Apartaestudio", "Luminoso", new BigDecimal("1300.00"),
                "Bogota", "Calle 85 #12-30", 1, true
        );

        var ex = assertThrows(PropertyException.class, () -> controller.create(request, null));
        assertEquals("UNAUTHORIZED", ex.getCode());
    }

    @Test
    void tenantShouldReceiveForbiddenOnCreateUpdateAndDelete() {
        UUID id = UUID.randomUUID();
        AuthenticatedUser tenant = new AuthenticatedUser("tenant-1", "tenant@roomiesmart.com", "TENANT");
        CreatePropertyRequest createRequest = new CreatePropertyRequest(
                "Apartaestudio", "Luminoso", new BigDecimal("1300.00"),
                "Bogota", "Calle 85 #12-30", 1, true
        );
        UpdatePropertyRequest updateRequest = new UpdatePropertyRequest(
                "Nuevo titulo", "Nueva desc", new BigDecimal("1500.00"),
                "Medellin", "Cra 10 #20-30", 2, true
        );

        var createEx = assertThrows(PropertyException.class, () -> controller.create(createRequest, tenant));
        var updateEx = assertThrows(PropertyException.class, () -> controller.update(id, updateRequest, tenant));
        var deleteEx = assertThrows(PropertyException.class, () -> controller.delete(id, tenant));

        assertEquals("FORBIDDEN_OPERATION", createEx.getCode());
        assertEquals("Solo los propietarios pueden publicar o administrar propiedades.", createEx.getMessage());
        assertEquals("FORBIDDEN_OPERATION", updateEx.getCode());
        assertEquals("FORBIDDEN_OPERATION", deleteEx.getCode());
    }

    @Test
    void updateAndDeleteShouldPassRequesterId() {
        UUID id = UUID.randomUUID();
        AuthenticatedUser user = new AuthenticatedUser("owner-1", "ana@roomiesmart.com", "LANDLORD");
        UpdatePropertyRequest request = new UpdatePropertyRequest(
                "Nuevo titulo", "Nueva desc", new BigDecimal("1500.00"),
                "Medellin", "Cra 10 #20-30", 2, true
        );
        Property updated = new Property(
                id, request.title(), request.description(), request.price(),
                request.city(), request.address(), request.rooms(), "owner-1", true, Instant.now()
        );
        when(propertyUseCase.updateProperty(
                id, request.title(), request.description(), request.price(),
                request.city(), request.address(), request.rooms(), request.available(), "owner-1"))
                .thenReturn(updated);

        ResponseEntity<PropertyResponse> updateResp = controller.update(id, request, user);
        ResponseEntity<Void> deleteResp = controller.delete(id, user);

        assertEquals(HttpStatus.OK, updateResp.getStatusCode());
        assertEquals("Nuevo titulo", updateResp.getBody().title());
        assertEquals(HttpStatus.NO_CONTENT, deleteResp.getStatusCode());
        verify(propertyUseCase).deleteProperty(id, "owner-1");
    }

    private Property sampleProperty(String ownerId) {
        return new Property(
                UUID.randomUUID(),
                "Apartaestudio",
                "Luminoso",
                new BigDecimal("1300.00"),
                "Bogota",
                "Calle 85 #12-30",
                1,
                ownerId,
                true,
                Instant.now()
        );
    }
}
