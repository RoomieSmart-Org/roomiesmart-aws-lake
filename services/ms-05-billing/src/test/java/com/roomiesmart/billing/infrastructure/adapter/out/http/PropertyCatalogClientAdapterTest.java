package com.roomiesmart.billing.infrastructure.adapter.out.http;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withResourceNotFound;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.roomiesmart.billing.domain.model.SagaEvents.PropertyValidationResult;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class PropertyCatalogClientAdapterTest {

    private static final String BASE_URL = "http://ms-04-property-catalog:8084";

    @Test
    void validatePropertyShouldReturnExistsTrueWhenMs04RespondsOk() {
        UUID propertyId = UUID.randomUUID();
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        PropertyCatalogClientAdapter adapter = new PropertyCatalogClientAdapter(builder.build(), BASE_URL);

        server.expect(requestTo(BASE_URL + "/api/v1/properties/" + propertyId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"id\":\"" + propertyId + "\",\"title\":\"Apartamento Norte\"}", MediaType.APPLICATION_JSON));

        PropertyValidationResult result = adapter.validateProperty(propertyId);

        assertTrue(result.exists());
        assertFalse(result.fallbackUsed());
        assertEquals("Apartamento Norte", result.title());
        server.verify();
    }

    @Test
    void validatePropertyShouldReturnExistsFalseOn404() {
        UUID propertyId = UUID.randomUUID();
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        PropertyCatalogClientAdapter adapter = new PropertyCatalogClientAdapter(builder.build(), BASE_URL);

        server.expect(requestTo(BASE_URL + "/api/v1/properties/" + propertyId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withResourceNotFound());

        PropertyValidationResult result = adapter.validateProperty(propertyId);

        assertFalse(result.exists());
        assertFalse(result.fallbackUsed());
        server.verify();
    }

    @Test
    void resilience4jFallbackShouldReturnControlledResultWhenMs04IsDown() {
        UUID propertyId = UUID.randomUUID();
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        PropertyCatalogClientAdapter adapter = new PropertyCatalogClientAdapter(builder.build(), BASE_URL);

        server.expect(requestTo(BASE_URL + "/api/v1/properties/" + propertyId))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withServerError());

        CircuitBreaker cb = CircuitBreaker.ofDefaults("propertyCatalog");
        Supplier<PropertyValidationResult> decorated = CircuitBreaker.decorateSupplier(
                cb,
                () -> adapter.validateProperty(propertyId)
        );

        PropertyValidationResult result;
        try {
            result = decorated.get();
        } catch (Throwable ex) {
            result = adapter.validatePropertyFallback(propertyId, ex);
        }

        assertTrue(result.exists());
        assertTrue(result.fallbackUsed());
        assertTrue(result.title().contains("fallback"));
        server.verify();
    }
}
