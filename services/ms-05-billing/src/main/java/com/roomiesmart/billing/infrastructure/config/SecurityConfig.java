package com.roomiesmart.billing.infrastructure.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.roomiesmart.billing.application.service.BillingService;
import com.roomiesmart.billing.domain.port.in.BillingUseCase;
import com.roomiesmart.billing.domain.port.out.InvoiceRepositoryPort;
import com.roomiesmart.billing.domain.port.out.PropertyValidationPort;
import com.roomiesmart.billing.domain.port.out.SagaEventPublisherPort;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final ObjectMapper objectMapper;
    private final SecretKey secretKey;
    private final String allowedOrigins;

    public SecurityConfig(
            ObjectMapper objectMapper,
            @Value("${security.jwt.secret}") String base64Secret,
            @Value("${cors.allowed-origins:*}") String allowedOrigins) {
        this.objectMapper = objectMapper;
        this.secretKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(base64Secret));
        this.allowedOrigins = allowedOrigins;
    }

    @Bean
    public BillingUseCase billingUseCase(
            InvoiceRepositoryPort invoiceRepositoryPort,
            PropertyValidationPort propertyValidationPort,
            SagaEventPublisherPort sagaEventPublisherPort) {
        return new BillingService(invoiceRepositoryPort, propertyValidationPort, sagaEventPublisherPort);
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .cors(Customizer.withDefaults())
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex.authenticationEntryPoint(unauthorizedEntryPoint()))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/actuator/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/billing/ping").permitAll()
                        .requestMatchers("/graphql", "/api/v1/billing/**").authenticated()
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter(), UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    @Bean
    public OncePerRequestFilter jwtAuthenticationFilter() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(
                    HttpServletRequest request,
                    HttpServletResponse response,
                    FilterChain filterChain) throws ServletException, IOException {
                String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
                if (authHeader != null && authHeader.startsWith("Bearer ")) {
                    String token = authHeader.substring(7).trim();
                    try {
                        Claims claims = Jwts.parser()
                                .verifyWith(secretKey)
                                .build()
                                .parseSignedClaims(token)
                                .getPayload();
                        String tokenType = claims.get("type", String.class);
                        if (!"REFRESH".equalsIgnoreCase(tokenType) && claims.getSubject() != null) {
                            String role = claims.get("role", String.class);
                            String normalizedRole = role != null ? role.trim().toUpperCase(Locale.ROOT) : "TENANT";
                            AuthenticatedPrincipal principal = new AuthenticatedPrincipal(
                                    claims.getSubject(),
                                    claims.get("email", String.class),
                                    normalizedRole
                            );
                            var auth = new UsernamePasswordAuthenticationToken(
                                    principal,
                                    null,
                                    List.of(new SimpleGrantedAuthority("ROLE_" + normalizedRole))
                            );
                            SecurityContextHolder.getContext().setAuthentication(auth);
                        }
                    } catch (JwtException | IllegalArgumentException ex) {
                        SecurityContextHolder.clearContext();
                        request.setAttribute("jwt_error", "Token JWT invalido o expirado.");
                    }
                }
                filterChain.doFilter(request, response);
            }
        };
    }

    @Bean
    public AuthenticationEntryPoint unauthorizedEntryPoint() {
        return (request, response, authException) -> {
            String message = request.getAttribute("jwt_error") instanceof String err && !err.isBlank()
                    ? err
                    : "Se requiere un token Bearer valido para acceder a facturacion.";
            response.setStatus(HttpStatus.UNAUTHORIZED.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");
            objectMapper.writeValue(response.getWriter(), Map.of(
                    "error", "UNAUTHORIZED",
                    "message", message,
                    "timestamp", Instant.now().toString()
            ));
        };
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        config.setAllowedOriginPatterns(origins.isEmpty() ? List.of("*") : origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Authorization", "Content-Type"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    public record AuthenticatedPrincipal(String userId, String email, String role) {
    }
}
