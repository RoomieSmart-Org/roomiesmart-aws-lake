package com.roomiesmart.property.domain.exception;

import java.util.UUID;

public class PropertyException extends RuntimeException {

    private final String code;

    public PropertyException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static PropertyException notFound(UUID id) {
        return new PropertyException("PROPERTY_NOT_FOUND", "No se encontro la propiedad con id: " + id);
    }

    public static PropertyException forbidden(String message) {
        return new PropertyException("FORBIDDEN_OPERATION", message);
    }

    public static PropertyException unauthorized(String message) {
        return new PropertyException("UNAUTHORIZED", message);
    }

    public static PropertyException invalidData(String message) {
        return new PropertyException("INVALID_PROPERTY_DATA", message);
    }

    public static PropertyException serviceUnavailable(String message) {
        return new PropertyException("SERVICE_UNAVAILABLE", message);
    }
}
