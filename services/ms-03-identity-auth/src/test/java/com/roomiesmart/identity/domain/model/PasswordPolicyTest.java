package com.roomiesmart.identity.domain.model;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.roomiesmart.identity.domain.exception.AuthException;
import com.roomiesmart.identity.infrastructure.adapter.in.rest.dto.RegisterRequest;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PasswordPolicyTest {

    private static Validator validator;

    @BeforeAll
    static void initValidator() {
        validator = Validation.buildDefaultValidatorFactory().getValidator();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "Secret123!",
            "Roomie@2026",
            "Aa1$bcde",
            "Valid_Pass.99#-",
            "StrongPass%7?&*"
    })
    void validPasswordsShouldPassPolicyAndDtoValidation(String password) {
        assertDoesNotThrow(() -> PasswordPolicy.validate(password));

        var request = new RegisterRequest("ana@roomiesmart.com", password, "Ana Perez", Role.TENANT);
        assertTrue(validator.validate(request).isEmpty());
    }

    @Test
    void maxLength64PasswordShouldPass() {
        String exact64 = "Aa1@" + "x".repeat(60);
        assertEquals(64, exact64.length());
        assertDoesNotThrow(() -> PasswordPolicy.validate(exact64));

        var request = new RegisterRequest("ana@roomiesmart.com", exact64, "Ana Perez", Role.LANDLORD);
        assertTrue(validator.validate(request).isEmpty());
    }

    @Test
    void tooShortOrTooLongPasswordsShouldFail() {
        String tooShort = "Aa1@bcd"; // 7 chars
        String tooLong = "Aa1@" + "x".repeat(61); // 65 chars

        var shortEx = assertThrows(AuthException.class, () -> PasswordPolicy.validate(tooShort));
        assertEquals("INVALID_PASSWORD", shortEx.getCode());

        var longEx = assertThrows(AuthException.class, () -> PasswordPolicy.validate(tooLong));
        assertEquals("INVALID_PASSWORD", longEx.getCode());

        assertFalse(validator.validate(new RegisterRequest("a@b.com", tooShort, "Ana", Role.TENANT)).isEmpty());
        assertFalse(validator.validate(new RegisterRequest("a@b.com", tooLong, "Ana", Role.TENANT)).isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "secret123!",   // missing uppercase
            "SECRET123!",   // missing lowercase
            "SecretPass!",  // missing digit
            "Secret1234"    // missing symbol
    })
    void passwordsMissingComplexityShouldFail(String password) {
        var ex = assertThrows(AuthException.class, () -> PasswordPolicy.validate(password));
        assertEquals("INVALID_PASSWORD", ex.getCode());

        var request = new RegisterRequest("ana@roomiesmart.com", password, "Ana Perez", Role.TENANT);
        assertFalse(validator.validate(request).isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "Secret 123!",   // space
            "Secret123!\t",  // tab
            "Secret123<",    // disallowed <
            "Secret123\"",   // disallowed quote
            "Secret123/!",   // disallowed slash
            "Secret123ñ!"    // non-ASCII
    })
    void passwordsWithWhitespaceOrDisallowedCharsShouldFail(String password) {
        var ex = assertThrows(AuthException.class, () -> PasswordPolicy.validate(password));
        assertEquals("INVALID_PASSWORD", ex.getCode());

        var request = new RegisterRequest("ana@roomiesmart.com", password, "Ana Perez", Role.TENANT);
        assertFalse(validator.validate(request).isEmpty());
    }
}
