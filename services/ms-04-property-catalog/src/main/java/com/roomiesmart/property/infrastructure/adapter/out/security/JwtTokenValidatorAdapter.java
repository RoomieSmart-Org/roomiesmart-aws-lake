package com.roomiesmart.property.infrastructure.adapter.out.security;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.AuthenticatedUser;
import com.roomiesmart.property.domain.port.out.TokenValidatorPort;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class JwtTokenValidatorAdapter implements TokenValidatorPort {

    private final SecretKey secretKey;

    public JwtTokenValidatorAdapter(@Value("${security.jwt.secret}") String base64Secret) {
        this.secretKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(base64Secret));
    }

    @Override
    public AuthenticatedUser parseAndValidate(String token) {
        if (token == null || token.isBlank()) {
            throw PropertyException.unauthorized("Token JWT vacio o ausente.");
        }

        try {
            Claims claims = Jwts.parser()
                    .verifyWith(secretKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String tokenType = claims.get("type", String.class);
            if ("REFRESH".equalsIgnoreCase(tokenType)) {
                throw PropertyException.unauthorized("No se permite usar un refresh token para acceder a recursos.");
            }

            String userId = claims.getSubject();
            if (userId == null || userId.isBlank()) {
                throw PropertyException.unauthorized("El token no contiene un identificador de usuario valido.");
            }

            String email = claims.get("email", String.class);
            String role = claims.get("role", String.class);

            return new AuthenticatedUser(userId, email != null ? email : "", role != null ? role : "TENANT");
        } catch (PropertyException ex) {
            throw ex;
        } catch (JwtException | IllegalArgumentException ex) {
            throw PropertyException.unauthorized("Token JWT invalido o expirado.");
        }
    }
}
