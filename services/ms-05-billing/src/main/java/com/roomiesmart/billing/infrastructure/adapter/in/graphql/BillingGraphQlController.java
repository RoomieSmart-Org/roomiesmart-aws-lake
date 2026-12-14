package com.roomiesmart.billing.infrastructure.adapter.in.graphql;

import com.roomiesmart.billing.domain.model.Invoice;
import com.roomiesmart.billing.domain.port.in.BillingUseCase;
import com.roomiesmart.billing.infrastructure.config.SecurityConfig.AuthenticatedPrincipal;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;

@Controller
public class BillingGraphQlController {

    private final BillingUseCase billingUseCase;

    public BillingGraphQlController(BillingUseCase billingUseCase) {
        this.billingUseCase = billingUseCase;
    }

    @QueryMapping
    public List<Invoice> invoices() {
        return billingUseCase.getAllInvoices();
    }

    @QueryMapping
    public Invoice invoiceById(@Argument UUID id) {
        return billingUseCase.getInvoiceById(id);
    }

    @QueryMapping
    public List<Invoice> invoicesByProperty(@Argument UUID propertyId) {
        return billingUseCase.getInvoicesByProperty(propertyId);
    }

    @MutationMapping
    public Invoice createInvoice(@Argument CreateInvoiceInput input) {
        String userId = resolveCurrentUserId();
        return billingUseCase.createInvoice(
                input.propertyId(),
                userId,
                BigDecimal.valueOf(input.amount()),
                input.description(),
                input.meterReadingId()
        );
    }

    @MutationMapping
    public Invoice markInvoicePaid(@Argument UUID id) {
        return billingUseCase.markInvoicePaid(id);
    }

    private String resolveCurrentUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthenticatedPrincipal principal) {
            return principal.userId();
        }
        return auth != null && auth.getName() != null ? auth.getName() : "system";
    }

    public record CreateInvoiceInput(
            UUID propertyId,
            double amount,
            String description,
            String meterReadingId
    ) {
    }
}
