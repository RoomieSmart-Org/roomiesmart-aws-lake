package com.roomiesmart.billing.infrastructure.adapter.in.web;

import com.roomiesmart.billing.domain.exception.BillingException;
import com.roomiesmart.billing.domain.model.Invoice;
import com.roomiesmart.billing.domain.port.in.BillingUseCase;
import com.roomiesmart.billing.infrastructure.config.SecurityConfig.AuthenticatedPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/billing")
public class BillingRestController {

    private final BillingUseCase billingUseCase;

    public BillingRestController(BillingUseCase billingUseCase) {
        this.billingUseCase = billingUseCase;
    }

    @GetMapping("/ping")
    public ResponseEntity<Map<String, Object>> ping() {
        return ResponseEntity.ok(Map.of(
                "service", "ms-05-billing",
                "status", "UP",
                "timestamp", Instant.now().toString()
        ));
    }

    @GetMapping("/invoices")
    public ResponseEntity<List<Invoice>> listInvoices() {
        return ResponseEntity.ok(billingUseCase.getAllInvoices());
    }

    @GetMapping("/invoices/{id}")
    public ResponseEntity<Invoice> getInvoice(@PathVariable UUID id) {
        return ResponseEntity.ok(billingUseCase.getInvoiceById(id));
    }

    @GetMapping("/invoices/property/{propertyId}")
    public ResponseEntity<List<Invoice>> getByProperty(@PathVariable UUID propertyId) {
        return ResponseEntity.ok(billingUseCase.getInvoicesByProperty(propertyId));
    }

    @PostMapping("/invoices")
    public ResponseEntity<Invoice> createInvoice(
            @Valid @RequestBody CreateInvoiceRequest request,
            @AuthenticationPrincipal AuthenticatedPrincipal principal) {
        String userId = (principal != null && principal.userId() != null && !principal.userId().isBlank())
                ? principal.userId()
                : request.userId();
        Invoice created = billingUseCase.createInvoice(
                request.propertyId(),
                userId,
                request.amount(),
                request.description(),
                request.meterReadingId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/invoices/{id}/pay")
    public ResponseEntity<Invoice> markPaid(@PathVariable UUID id) {
        return ResponseEntity.ok(billingUseCase.markInvoicePaid(id));
    }

    @ExceptionHandler(BillingException.class)
    public ResponseEntity<Map<String, Object>> handleBillingException(BillingException ex) {
        HttpStatus status = switch (ex.getCode()) {
            case "INVOICE_NOT_FOUND", "PROPERTY_NOT_FOUND" -> HttpStatus.NOT_FOUND;
            case "UNAUTHORIZED" -> HttpStatus.UNAUTHORIZED;
            case "INVALID_STATE_TRANSITION" -> HttpStatus.CONFLICT;
            case "SERVICE_UNAVAILABLE" -> HttpStatus.SERVICE_UNAVAILABLE;
            default -> HttpStatus.BAD_REQUEST;
        };
        return ResponseEntity.status(status).body(Map.of(
                "error", ex.getCode(),
                "message", ex.getMessage(),
                "timestamp", Instant.now().toString()
        ));
    }

    public record CreateInvoiceRequest(
            @NotNull(message = "propertyId es obligatorio") UUID propertyId,
            String userId,
            @NotNull(message = "amount es obligatorio")
            @DecimalMin(value = "0.01", message = "amount debe ser mayor a cero")
            BigDecimal amount,
            String description,
            String meterReadingId
    ) {
    }
}
