package com.roomiesmart.billing.infrastructure.adapter.out.http;

import com.roomiesmart.billing.domain.model.SagaEvents.PropertyValidationResult;
import com.roomiesmart.billing.domain.port.out.PropertyValidationPort;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import io.github.resilience4j.timelimiter.annotation.TimeLimiter;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

@Component
public class PropertyCatalogClientAdapter implements PropertyValidationPort {

    private static final Logger log = LoggerFactory.getLogger(PropertyCatalogClientAdapter.class);
    private static final Duration HTTP_TIMEOUT = Duration.ofSeconds(3);

    private final RestClient restClient;
    private final String propertyCatalogBaseUrl;

    @Autowired
    public PropertyCatalogClientAdapter(
            @Value("${billing.property-catalog.url:http://ms-04-property-catalog:8084}") String propertyCatalogBaseUrl) {
        this(buildRestClient(), propertyCatalogBaseUrl);
    }

    PropertyCatalogClientAdapter(RestClient restClient, String propertyCatalogBaseUrl) {
        this.restClient = restClient;
        this.propertyCatalogBaseUrl = propertyCatalogBaseUrl.replaceAll("/+$", "");
    }

    @Override
    @CircuitBreaker(name = "propertyCatalog", fallbackMethod = "validatePropertyFallback")
    @Retry(name = "propertyCatalog")
    public PropertyValidationResult validateProperty(UUID propertyId) {
        String url = propertyCatalogBaseUrl + "/api/v1/properties/" + propertyId;
        try {
            Map<String, Object> body = restClient.get()
                    .uri(url)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            String title = body != null && body.get("title") != null
                    ? String.valueOf(body.get("title"))
                    : "Propiedad";
            return new PropertyValidationResult(propertyId, true, title, false);
        } catch (HttpClientErrorException.NotFound ex) {
            return new PropertyValidationResult(propertyId, false, null, false);
        }
    }

    @CircuitBreaker(name = "propertyCatalog", fallbackMethod = "validatePropertyAsyncFallback")
    @Retry(name = "propertyCatalog")
    @TimeLimiter(name = "propertyCatalog")
    public CompletableFuture<PropertyValidationResult> validatePropertyAsync(UUID propertyId) {
        return CompletableFuture.supplyAsync(() -> validateProperty(propertyId));
    }

    PropertyValidationResult validatePropertyFallback(UUID propertyId, Throwable ex) {
        log.warn("Fallback Resilience4j activado al consultar ms-04-property-catalog para propiedad {}: {}",
                propertyId, ex.getMessage());
        return new PropertyValidationResult(
                propertyId,
                true,
                "Propiedad (validacion diferida por fallback)",
                true
        );
    }

    CompletableFuture<PropertyValidationResult> validatePropertyAsyncFallback(UUID propertyId, Throwable ex) {
        return CompletableFuture.completedFuture(validatePropertyFallback(propertyId, ex));
    }

    private static RestClient buildRestClient() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(HTTP_TIMEOUT);
        requestFactory.setReadTimeout(HTTP_TIMEOUT);
        return RestClient.builder()
                .requestFactory(requestFactory)
                .build();
    }
}
