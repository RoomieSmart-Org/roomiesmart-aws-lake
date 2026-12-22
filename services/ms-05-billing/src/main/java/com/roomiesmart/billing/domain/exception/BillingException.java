package com.roomiesmart.billing.domain.exception;

import java.util.UUID;

public class BillingException extends RuntimeException {

    private final String code;

    public BillingException(String code, String message) {
        super(message);
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static BillingException invoiceNotFound(UUID id) {
        return new BillingException("INVOICE_NOT_FOUND", "No se encontro la factura con id: " + id);
    }

    public static BillingException propertyNotFound(UUID propertyId) {
        return new BillingException("PROPERTY_NOT_FOUND", "No existe la propiedad con id: " + propertyId);
    }

    public static BillingException invalidData(String message) {
        return new BillingException("INVALID_INVOICE_DATA", message);
    }

    public static BillingException invalidState(String message) {
        return new BillingException("INVALID_STATE_TRANSITION", message);
    }

    public static BillingException unauthorized(String message) {
        return new BillingException("UNAUTHORIZED", message);
    }

    public static BillingException serviceUnavailable(String message) {
        return new BillingException("SERVICE_UNAVAILABLE", message);
    }
}
