package com.roomiesmart.identity.application.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomiesmart.identity.domain.exception.AuthException;
import com.roomiesmart.identity.domain.model.Role;
import com.roomiesmart.identity.domain.model.TokenClaims;
import com.roomiesmart.identity.domain.model.User;
import com.roomiesmart.identity.domain.port.out.LoginNotificationPort;
import com.roomiesmart.identity.domain.port.out.PasswordEncoderPort;
import com.roomiesmart.identity.domain.port.out.SessionStorePort;
import com.roomiesmart.identity.domain.port.out.TokenProviderPort;
import com.roomiesmart.identity.domain.port.out.UserRepositoryPort;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepositoryPort userRepository;
    @Mock
    private PasswordEncoderPort passwordEncoder;
    @Mock
    private TokenProviderPort tokenProvider;
    @Mock
    private SessionStorePort sessionStore;
    @Mock
    private LoginNotificationPort loginNotificationPort;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(
                userRepository,
                passwordEncoder,
                tokenProvider,
                sessionStore,
                loginNotificationPort
        );
    }

    @Test
    void registerShouldCreateUserAndSaveRedisSession() {
        when(userRepository.existsByEmail("ana@roomiesmart.com")).thenReturn(false);
        when(passwordEncoder.encode("Secret123!")).thenReturn("$2a$10$hashed");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(tokenProvider.generateAccessToken(any(User.class))).thenReturn("access-jwt");
        when(tokenProvider.generateRefreshToken(any(User.class))).thenReturn("refresh-jwt");
        when(tokenProvider.getAccessTokenExpirationSeconds()).thenReturn(3600L);
        when(tokenProvider.getRefreshTokenExpirationSeconds()).thenReturn(604800L);

        var tokens = authService.register("  ANA@RoomieSmart.com ", "Secret123!", "Ana Perez", Role.TENANT);

        assertNotNull(tokens);
        assertEquals("access-jwt", tokens.accessToken());
        assertEquals("Bearer", tokens.tokenType());
        verify(sessionStore).saveActiveSession(any(String.class), eq("refresh-jwt"), eq(604800L));
        verify(loginNotificationPort, never()).notifyLogin(any(), any(), any(), any());
    }

    @Test
    void registerShouldThrowWhenEmailAlreadyExists() {
        when(userRepository.existsByEmail("ana@roomiesmart.com")).thenReturn(true);

        var ex = assertThrows(AuthException.class, () ->
                authService.register("ana@roomiesmart.com", "Secret123!", "Ana Perez", Role.TENANT));

        assertEquals("EMAIL_ALREADY_EXISTS", ex.getCode());
        verify(userRepository, never()).save(any());
    }

    @Test
    void registerShouldRejectWeakOrDisallowedPasswordBeforeSaving() {
        var shortEx = assertThrows(AuthException.class, () ->
                authService.register("ana@roomiesmart.com", "Aa1!", "Ana Perez", Role.TENANT));
        assertEquals("INVALID_PASSWORD", shortEx.getCode());

        var noSymbolEx = assertThrows(AuthException.class, () ->
                authService.register("ana@roomiesmart.com", "Secret1234", "Ana Perez", Role.TENANT));
        assertEquals("INVALID_PASSWORD", noSymbolEx.getCode());

        var spaceEx = assertThrows(AuthException.class, () ->
                authService.register("ana@roomiesmart.com", "Secret 123!", "Ana Perez", Role.TENANT));
        assertEquals("INVALID_PASSWORD", spaceEx.getCode());

        var disallowedCharEx = assertThrows(AuthException.class, () ->
                authService.register("ana@roomiesmart.com", "Secret123<", "Ana Perez", Role.TENANT));
        assertEquals("INVALID_PASSWORD", disallowedCharEx.getCode());

        verify(userRepository, never()).existsByEmail(any());
        verify(userRepository, never()).save(any());
    }

    @Test
    void loginShouldReturnTokensAndNotifyLoginAfterGeneratingJwt() {
        var existingUser = new User("u-1", "ana@roomiesmart.com", "$2a$10$hashed", "Ana", Role.LANDLORD, Instant.now());
        when(userRepository.findByEmail("ana@roomiesmart.com")).thenReturn(Optional.of(existingUser));
        when(passwordEncoder.matches("Secret123!", "$2a$10$hashed")).thenReturn(true);
        when(tokenProvider.generateAccessToken(existingUser)).thenReturn("access-jwt");
        when(tokenProvider.generateRefreshToken(existingUser)).thenReturn("refresh-jwt");
        when(tokenProvider.getAccessTokenExpirationSeconds()).thenReturn(3600L);
        when(tokenProvider.getRefreshTokenExpirationSeconds()).thenReturn(604800L);

        var tokens = authService.login("ana@roomiesmart.com", "Secret123!");

        assertEquals("access-jwt", tokens.accessToken());
        InOrder order = inOrder(tokenProvider, sessionStore, loginNotificationPort);
        order.verify(tokenProvider).generateAccessToken(existingUser);
        order.verify(sessionStore).saveActiveSession("u-1", "refresh-jwt", 604800L);
        order.verify(loginNotificationPort).notifyLogin(
                eq("ana@roomiesmart.com"),
                eq("Ana"),
                eq("LANDLORD"),
                any(Instant.class)
        );
    }

    @Test
    void loginShouldSucceedEvenWhenNotificationPortFails() {
        var existingUser = new User("u-1", "ana@roomiesmart.com", "$2a$10$hashed", "Ana", Role.LANDLORD, Instant.now());
        when(userRepository.findByEmail("ana@roomiesmart.com")).thenReturn(Optional.of(existingUser));
        when(passwordEncoder.matches("Secret123!", "$2a$10$hashed")).thenReturn(true);
        when(tokenProvider.generateAccessToken(existingUser)).thenReturn("access-jwt");
        when(tokenProvider.generateRefreshToken(existingUser)).thenReturn("refresh-jwt");
        when(tokenProvider.getAccessTokenExpirationSeconds()).thenReturn(3600L);
        when(tokenProvider.getRefreshTokenExpirationSeconds()).thenReturn(604800L);
        doThrow(new RuntimeException("n8n timeout"))
                .when(loginNotificationPort)
                .notifyLogin(any(), any(), any(), any());

        var tokens = authService.login("ana@roomiesmart.com", "Secret123!");

        assertNotNull(tokens);
        assertEquals("access-jwt", tokens.accessToken());
        verify(loginNotificationPort).notifyLogin(
                eq("ana@roomiesmart.com"),
                eq("Ana"),
                eq("LANDLORD"),
                any(Instant.class)
        );
    }

    @Test
    void loginShouldThrowWhenPasswordIsWrong() {
        var existingUser = new User("u-1", "ana@roomiesmart.com", "$2a$10$hashed", "Ana", Role.TENANT, Instant.now());
        when(userRepository.findByEmail("ana@roomiesmart.com")).thenReturn(Optional.of(existingUser));
        when(passwordEncoder.matches("WrongPass", "$2a$10$hashed")).thenReturn(false);

        var ex = assertThrows(AuthException.class, () ->
                authService.login("ana@roomiesmart.com", "WrongPass"));

        assertEquals("INVALID_CREDENTIALS", ex.getCode());
        verify(loginNotificationPort, never()).notifyLogin(any(), any(), any(), any());
    }

    @Test
    void validateTokenShouldRejectBlacklistedToken() {
        when(sessionStore.isTokenBlacklisted("revoked-jwt")).thenReturn(true);

        var ex = assertThrows(AuthException.class, () -> authService.validateToken("revoked-jwt"));

        assertEquals("INVALID_TOKEN", ex.getCode());
        verify(tokenProvider, never()).parseAndValidate(any());
    }

    @Test
    void logoutShouldBlacklistTokenAndRevokeSession() {
        var claims = new TokenClaims("u-1", "ana@roomiesmart.com", Role.TENANT, true);
        when(sessionStore.isTokenBlacklisted("valid-jwt")).thenReturn(false);
        when(tokenProvider.parseAndValidate("valid-jwt")).thenReturn(claims);
        when(tokenProvider.getAccessTokenExpirationSeconds()).thenReturn(3600L);

        authService.logout("valid-jwt");

        verify(sessionStore).blacklistAccessToken("valid-jwt", 3600L);
        verify(sessionStore).revokeUserSession("u-1");
    }
}