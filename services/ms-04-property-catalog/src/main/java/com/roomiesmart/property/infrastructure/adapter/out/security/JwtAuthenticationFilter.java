package com.roomiesmart.property.infrastructure.adapter.out.security;

import com.roomiesmart.property.domain.exception.PropertyException;
import com.roomiesmart.property.domain.model.AuthenticatedUser;
import com.roomiesmart.property.domain.port.out.TokenValidatorPort;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final TokenValidatorPort tokenValidatorPort;

    public JwtAuthenticationFilter(TokenValidatorPort tokenValidatorPort) {
        this.tokenValidatorPort = tokenValidatorPort;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7).trim();
            try {
                AuthenticatedUser user = tokenValidatorPort.parseAndValidate(token);
                String normalizedRole = user.role() != null ? user.role().trim().toUpperCase(Locale.ROOT) : "TENANT";
                String authority = "ROLE_" + normalizedRole;
                UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                        user,
                        null,
                        List.of(new SimpleGrantedAuthority(authority))
                );
                SecurityContextHolder.getContext().setAuthentication(authentication);
            } catch (PropertyException ex) {
                SecurityContextHolder.clearContext();
                request.setAttribute("jwt_error", ex.getMessage());
            }
        }

        filterChain.doFilter(request, response);
    }
}
