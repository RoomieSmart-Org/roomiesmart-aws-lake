package com.roomiesmart.identity.infrastructure.adapter.out.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.roomiesmart.identity.domain.model.Role;
import com.roomiesmart.identity.domain.model.User;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class JpaUserRepositoryAdapterTest {

    @Mock
    private SpringDataUserRepository springDataRepository;

    private JpaUserRepositoryAdapter adapter;

    @BeforeEach
    void setUp() {
        adapter = new JpaUserRepositoryAdapter(springDataRepository);
    }

    @Test
    void saveShouldMapEntityAndReturnDomainUser() {
        Instant now = Instant.now();
        User user = new User("user-uuid-1", "ana@roomiesmart.com", "$2a$10$hash", "Ana Perez", Role.LANDLORD, now);
        when(springDataRepository.save(any(UserJpaEntity.class))).thenAnswer(inv -> inv.getArgument(0));

        User saved = adapter.save(user);

        assertEquals("user-uuid-1", saved.id());
        assertEquals("ana@roomiesmart.com", saved.email());
        assertEquals(Role.LANDLORD, saved.role());
        assertEquals(now, saved.createdAt());
        verify(springDataRepository).save(any(UserJpaEntity.class));
    }

    @Test
    void findByEmailShouldReturnMappedDomainUserWhenPresent() {
        Instant now = Instant.now();
        UserJpaEntity entity = new UserJpaEntity(
                "user-uuid-2", "carlos@roomiesmart.com", "$2a$10$hash", "Carlos Ruiz", Role.TENANT, now);
        when(springDataRepository.findByEmail("carlos@roomiesmart.com")).thenReturn(Optional.of(entity));

        Optional<User> found = adapter.findByEmail("carlos@roomiesmart.com");

        assertTrue(found.isPresent());
        assertEquals("user-uuid-2", found.get().id());
        assertEquals(Role.TENANT, found.get().role());
    }

    @Test
    void existsByEmailShouldDelegateToSpringDataRepository() {
        when(springDataRepository.existsByEmail("ana@roomiesmart.com")).thenReturn(true);
        when(springDataRepository.existsByEmail("nuevo@roomiesmart.com")).thenReturn(false);

        assertTrue(adapter.existsByEmail("ana@roomiesmart.com"));
        assertFalse(adapter.existsByEmail("nuevo@roomiesmart.com"));
    }
}
