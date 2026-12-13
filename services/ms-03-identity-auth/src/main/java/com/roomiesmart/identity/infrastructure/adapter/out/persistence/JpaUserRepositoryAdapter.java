package com.roomiesmart.identity.infrastructure.adapter.out.persistence;

import com.roomiesmart.identity.domain.exception.AuthException;
import com.roomiesmart.identity.domain.model.User;
import com.roomiesmart.identity.domain.port.out.UserRepositoryPort;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class JpaUserRepositoryAdapter implements UserRepositoryPort {

    private static final Logger log = LoggerFactory.getLogger(JpaUserRepositoryAdapter.class);

    private final SpringDataUserRepository repository;

    public JpaUserRepositoryAdapter(SpringDataUserRepository repository) {
        this.repository = repository;
    }

    @Override
    @CircuitBreaker(name = "userRepository", fallbackMethod = "fallbackSave")
    @Retry(name = "userRepository")
    public User save(User user) {
        UserJpaEntity saved = repository.save(toEntity(user));
        return toDomain(saved);
    }

    @Override
    @CircuitBreaker(name = "userRepository", fallbackMethod = "fallbackFindByEmail")
    @Retry(name = "userRepository")
    public Optional<User> findByEmail(String email) {
        return repository.findByEmail(email).map(this::toDomain);
    }

    @Override
    @CircuitBreaker(name = "userRepository", fallbackMethod = "fallbackExistsByEmail")
    @Retry(name = "userRepository")
    public boolean existsByEmail(String email) {
        return repository.existsByEmail(email);
    }

    private UserJpaEntity toEntity(User user) {
        return new UserJpaEntity(
                user.id(),
                user.email(),
                user.passwordHash(),
                user.fullName(),
                user.role(),
                user.createdAt()
        );
    }

    private User toDomain(UserJpaEntity entity) {
        return new User(
                entity.getId(),
                entity.getEmail(),
                entity.getPasswordHash(),
                entity.getFullName(),
                entity.getRole(),
                entity.getCreatedAt()
        );
    }

    private User fallbackSave(User user, Throwable ex) {
        log.error("Error de base de datos al guardar usuario {}: {}", user.email(), ex.getMessage());
        throw AuthException.serviceUnavailable("El servicio de identidad no esta disponible temporalmente.");
    }

    private Optional<User> fallbackFindByEmail(String email, Throwable ex) {
        log.error("Error de base de datos al buscar usuario {}: {}", email, ex.getMessage());
        throw AuthException.serviceUnavailable("El servicio de identidad no esta disponible temporalmente.");
    }

    private boolean fallbackExistsByEmail(String email, Throwable ex) {
        log.error("Error de base de datos al verificar correo {}: {}", email, ex.getMessage());
        throw AuthException.serviceUnavailable("El servicio de identidad no esta disponible temporalmente.");
    }
}
