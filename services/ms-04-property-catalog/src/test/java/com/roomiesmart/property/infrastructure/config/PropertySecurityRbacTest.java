package com.roomiesmart.property.infrastructure.config;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.roomiesmart.property.domain.model.Property;
import com.roomiesmart.property.domain.port.in.PropertyUseCase;
import com.roomiesmart.property.infrastructure.adapter.in.rest.GlobalExceptionHandler;
import com.roomiesmart.property.infrastructure.adapter.in.rest.PropertyController;
import com.roomiesmart.property.infrastructure.adapter.out.security.JwtAuthenticationFilter;
import com.roomiesmart.property.infrastructure.adapter.out.security.JwtTokenValidatorAdapter;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = PropertyController.class)
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtTokenValidatorAdapter.class,
        GlobalExceptionHandler.class
})
@TestPropertySource(properties = {
        "security.jwt.secret=Um9vbWllU21hcnRTdXBlclNlY3JldEtleUZvckxvY2FsRGV2MjAyNiE=",
        "cors.allowed-origins=*"
})
class PropertySecurityRbacTest {

    private static final String BASE64_SECRET =
            "Um9vbWllU21hcnRTdXBlclNlY3JldEtleUZvckxvY2FsRGV2MjAyNiE=";

    private static final String VALID_PROPERTY_JSON = """
            {
              "title": "Apartamento Chapinero",
              "description": "Luminoso y amoblado",
              "price": 1400.00,
              "city": "Bogota",
              "address": "Calle 53 #7-20",
              "rooms": 2,
              "available": true
            }
            """;

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private PropertyUseCase propertyUseCase;

    @Test
    void tenantShouldBeAllowedToListAndViewProperties() throws Exception {
        UUID id = UUID.randomUUID();
        Property prop = sampleProperty(id, "landlord-1");
        when(propertyUseCase.listProperties(null, null)).thenReturn(List.of(prop));
        when(propertyUseCase.getPropertyById(id)).thenReturn(prop);

        String tenantJwt = buildToken("tenant-1", "tenant@roomiesmart.com", "TENANT");

        mockMvc.perform(get("/api/v1/properties")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tenantJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Apartamento Chapinero"));

        mockMvc.perform(get("/api/v1/properties/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tenantJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()));
    }

    @Test
    void tenantShouldReceive403OnCreateUpdateAndDelete() throws Exception {
        UUID id = UUID.randomUUID();
        String tenantJwt = buildToken("tenant-1", "tenant@roomiesmart.com", "TENANT");

        mockMvc.perform(post("/api/v1/properties")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tenantJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_PROPERTY_JSON))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("FORBIDDEN_OPERATION"))
                .andExpect(jsonPath("$.message")
                        .value("Solo los propietarios pueden publicar o administrar propiedades."));

        mockMvc.perform(put("/api/v1/properties/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tenantJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_PROPERTY_JSON))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("FORBIDDEN_OPERATION"))
                .andExpect(jsonPath("$.message")
                        .value("Solo los propietarios pueden publicar o administrar propiedades."));

        mockMvc.perform(delete("/api/v1/properties/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tenantJwt))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("FORBIDDEN_OPERATION"))
                .andExpect(jsonPath("$.message")
                        .value("Solo los propietarios pueden publicar o administrar propiedades."));
    }

    @Test
    void landlordShouldBeAllowedToCreateUpdateAndDelete() throws Exception {
        UUID id = UUID.randomUUID();
        Property prop = sampleProperty(id, "landlord-1");

        when(propertyUseCase.createProperty(
                any(), any(), any(), any(), any(), anyInt(), any(), eq("landlord-1")))
                .thenReturn(prop);
        when(propertyUseCase.updateProperty(
                eq(id), any(), any(), any(), any(), any(), anyInt(), any(), eq("landlord-1")))
                .thenReturn(prop);
        doNothing().when(propertyUseCase).deleteProperty(id, "landlord-1");

        String landlordJwt = buildToken("landlord-1", "landlord@roomiesmart.com", "LANDLORD");

        mockMvc.perform(post("/api/v1/properties")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + landlordJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_PROPERTY_JSON))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.ownerId").value("landlord-1"));

        mockMvc.perform(put("/api/v1/properties/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + landlordJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_PROPERTY_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()));

        mockMvc.perform(delete("/api/v1/properties/{id}", id)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + landlordJwt))
                .andExpect(status().isNoContent());
    }

    @Test
    void adminShouldBeAllowedToCreateProperty() throws Exception {
        UUID id = UUID.randomUUID();
        Property prop = sampleProperty(id, "admin-1");
        when(propertyUseCase.createProperty(
                any(), any(), any(), any(), any(), anyInt(), any(), eq("admin-1")))
                .thenReturn(prop);

        String adminJwt = buildToken("admin-1", "admin@roomiesmart.com", "ADMIN");

        mockMvc.perform(post("/api/v1/properties")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_PROPERTY_JSON))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.ownerId").value("admin-1"));
    }

    private String buildToken(String userId, String email, String role) {
        SecretKey key = Keys.hmacShaKeyFor(Decoders.BASE64.decode(BASE64_SECRET));
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(userId)
                .claim("email", email)
                .claim("role", role)
                .claim("type", "ACCESS")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(key)
                .compact();
    }

    private Property sampleProperty(UUID id, String ownerId) {
        return new Property(
                id,
                "Apartamento Chapinero",
                "Luminoso y amoblado",
                new BigDecimal("1400.00"),
                "Bogota",
                "Calle 53 #7-20",
                2,
                ownerId,
                true,
                Instant.now()
        );
    }
}
