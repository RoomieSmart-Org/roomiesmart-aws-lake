package com.roomiesmart.property.infrastructure.adapter.out.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.AuthenticatedUser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import java.time.Instant;
import java.util.Date;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class JwtTokenValidatorAdapterTest {

    private static final String BASE64_SECRET =
            "Um9vbWllU21hcnRTdXBlclNlY3JldEtleUZvckxvY2FsRGV2MjAyNiE=";

    private JwtTokenValidatorAdapter validator;
    private SecretKey secretKey;

    @BeforeEach
    void setUp() {
        validator = new JwtTokenValidatorAdapter(BASE64_SECRET);
        secretKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(BASE64_SECRET));
    }

    @Test
    void parseAndValidateShouldReturnAuthenticatedUserForValidAccessToken() {
        Instant now = Instant.now();
        String token = Jwts.builder()
                .subject("user-123")
                .claim("email", "landlord@roomiesmart.com")
                .claim("role", "LANDLORD")
                .claim("type", "ACCESS")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(secretKey)
                .compact();

        AuthenticatedUser user = validator.parseAndValidate(token);

        assertEquals("user-123", user.userId());
        assertEquals("landlord@roomiesmart.com", user.email());
        assertEquals("LANDLORD", user.role());
    }

    @Test
    void parseAndValidateShouldRejectRefreshToken() {
        Instant now = Instant.now();
        String refreshToken = Jwts.builder()
                .subject("user-123")
                .claim("email", "landlord@roomiesmart.com")
                .claim("role", "LANDLORD")
                .claim("type", "REFRESH")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(3600)))
                .signWith(secretKey)
                .compact();

        var ex = assertThrows(PropertyException.class, () -> validator.parseAndValidate(refreshToken));

        assertEquals("UNAUTHORIZED", ex.getCode());
    }

    @Test
    void parseAndValidateShouldRejectExpiredToken() {
        Instant past = Instant.now().minusSeconds(600);
        String expiredToken = Jwts.builder()
                .subject("user-123")
                .claim("type", "ACCESS")
                .issuedAt(Date.from(past.minusSeconds(60)))
                .expiration(Date.from(past))
                .signWith(secretKey)
                .compact();

        var ex = assertThrows(PropertyException.class, () -> validator.parseAndValidate(expiredToken));

        assertEquals("UNAUTHORIZED", ex.getCode());
    }

    @Test
    void parseAndValidateShouldRejectInvalidSignatureOrBlankToken() {
        var blankEx = assertThrows(PropertyException.class, () -> validator.parseAndValidate(" "));
        assertEquals("UNAUTHORIZED", blankEx.getCode());

        var invalidEx = assertThrows(PropertyException.class, () -> validator.parseAndValidate("not.a.jwt"));
        assertEquals("UNAUTHORIZED", invalidEx.getCode());
    }
}
