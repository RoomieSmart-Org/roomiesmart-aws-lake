package com.roomiesmart.property.application;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.roomiesmart.property.infrastructure.adapter.in.rest.HealthPingController;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class PropertyCatalogSmokeTest {

    @Test
    void pingEndpointReturnsUpStatus() {
        var controller = new HealthPingController();
        var response = controller.ping();

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("ms-04-property-catalog", response.getBody().get("service"));
        assertEquals("UP", response.getBody().get("status"));
    }
}
