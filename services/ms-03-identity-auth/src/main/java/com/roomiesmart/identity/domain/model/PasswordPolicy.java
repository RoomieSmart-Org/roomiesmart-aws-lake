package com.roomiesmart.identity.domain.model;

import com.roomiesmart.identity.domain.exception.AuthException;

public final class PasswordPolicy {

    public static final int MIN_LENGTH = 8;
    public static final int MAX_LENGTH = 64;
    public static final String ALLOWED_SYMBOLS = "@$!%*?&.#_-";
    public static final String PASSWORD_REGEX =
            "^(?=.*[A-Z])(?=.*[a-z])(?=.*\\d)(?=.*[@$!%*?&.#_\\-])[A-Za-z\\d@$!%*?&.#_\\-]{8,64}$";

    private PasswordPolicy() {
    }

    public static void validate(String password) {
        if (password == null || password.isEmpty()) {
            throw AuthException.invalidPassword("La contraseña es obligatoria.");
        }

        if (password.length() < MIN_LENGTH || password.length() > MAX_LENGTH) {
            throw AuthException.invalidPassword(
                    "La contraseña debe tener entre 8 y 64 caracteres."
            );
        }

        boolean hasUpper = false;
        boolean hasLower = false;
        boolean hasDigit = false;
        boolean hasSymbol = false;

        for (int i = 0; i < password.length(); i++) {
            char ch = password.charAt(i);
            if (Character.isWhitespace(ch)) {
                throw AuthException.invalidPassword(
                        "La contraseña no puede contener espacios en blanco."
                );
            }
            if (ch >= 'A' && ch <= 'Z') {
                hasUpper = true;
            } else if (ch >= 'a' && ch <= 'z') {
                hasLower = true;
            } else if (ch >= '0' && ch <= '9') {
                hasDigit = true;
            } else if (ALLOWED_SYMBOLS.indexOf(ch) >= 0) {
                hasSymbol = true;
            } else {
                throw AuthException.invalidPassword(
                        "La contraseña contiene caracteres no permitidos ('" + ch
                                + "'). Solo se permiten letras (A-Z, a-z), números (0-9) y los símbolos: "
                                + ALLOWED_SYMBOLS
                );
            }
        }

        if (!hasUpper || !hasLower || !hasDigit || !hasSymbol) {
            throw AuthException.invalidPassword(
                    "La contraseña debe incluir al menos 1 mayúscula, 1 minúscula, 1 número y 1 símbolo permitido ("
                            + ALLOWED_SYMBOLS + ")."
            );
        }
    }
}
