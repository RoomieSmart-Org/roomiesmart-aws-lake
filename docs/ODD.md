# Object Design Document (ODD) — RoomieSmart (`ms-03` y `ms-04`)

- **Microservicios cubiertos:** `services/ms-03-identity-auth` (`com.roomiesmart.identity`) y `services/ms-04-property-catalog` (`com.roomiesmart.property`)
- **Estándar:** Java 21 (`record`, `switch` expressions, pattern matching), Spring Boot 3.3.5, Arquitectura Hexagonal estricta
- **Documentos relacionados:** [SDD.md](./SDD.md) | [ms-03-identity-auth.md](./architecture/ms-03-identity-auth.md) | [ms-04-property-catalog.md](./architecture/ms-04-property-catalog.md)

---

## 1. Principios de Diseño Aplicados (SOLID y KISS)

El diseño orientado a objetos de ambos microservicios prioriza la mantenibilidad, testabilidad sin infraestructura externa y el bajo acoplamiento mediante **SOLID** (con énfasis en **SRP** y **DIP**) y **KISS**:

| Principio | Por qué se eligió | Implementación exacta en el código |
|---|---|---|
| **SRP** *(Single Responsibility Principle)* | Evitar clases "dios" difíciles de probar y aislar cambios en seguridad, persistencia, notificaciones o validación HTTP. | • `services/ms-03-identity-auth/.../domain/model/PasswordPolicy.java` (solo política de contraseñas)<br>• `services/ms-03-identity-auth/.../infrastructure/adapter/out/notification/N8nLoginNotificationAdapter.java` (solo envío HTTP asíncrono a n8n)<br>• `services/ms-03-identity-auth/.../infrastructure/adapter/in/rest/HealthPingController.java` separado de `AuthController.java`<br>• `services/ms-04-property-catalog/.../infrastructure/adapter/out/security/JwtTokenValidatorAdapter.java` (solo parsing/validación JJWT) separado de `JwtAuthenticationFilter.java` (solo integración Servlet/Spring Security) |
| **DIP** *(Dependency Inversion Principle)* | Garantizar que el núcleo de negocio (`domain` y `application`) no dependa de Spring, Hibernate, Redis ni JJWT, permitiendo tests unitarios puros con Mockito y cambio limpio de tecnología. | • `services/ms-03-identity-auth/.../application/service/AuthService.java` recibe 5 interfaces (`UserRepositoryPort`, `PasswordEncoderPort`, `TokenProviderPort`, `SessionStorePort`, `LoginNotificationPort`)<br>• `services/ms-04-property-catalog/.../application/service/PropertyService.java` depende solo de `PropertyRepositoryPort`<br>• El ensamblado concreto ocurre exclusivamente en `.../infrastructure/config/BeanConfiguration.java` en ambos servicios |
| **OCP** *(Open/Closed Principle)* | Poder agregar nuevos proveedores (ej. correo vía SES, autenticación vía Keycloak JWKS o nueva BD) sin modificar los casos de uso existentes. | • `LoginNotificationPort.java` permitió integrar `N8nLoginNotificationAdapter.java` sin acoplar `AuthService` a HTTP<br>• `TokenValidatorPort.java` permite cambiar `JwtTokenValidatorAdapter` por validación RS256/JWKS sin cambiar `JwtAuthenticationFilter` |
| **LSP** *(Liskov Substitution Principle)* | Asegurar intercambiabilidad real entre adaptadores en memoria, mocks de prueba y adaptadores JPA/Redis en producción. | • `JpaUserRepositoryAdapter.java` sustituyó a `InMemoryUserRepositoryAdapter` respetando exactamente el contrato de `UserRepositoryPort`<br>• `JpaPropertyRepositoryAdapter.java` cumple el contrato de `PropertyRepositoryPort` igual que sus dobles de prueba en `PropertyServiceTest.java` |
| **ISP** *(Interface Segregation Principle)* | Evitar interfaces sobrecargadas obligando a adaptadores a implementar métodos innecesarios. | • En MS-03 existen 5 puertos de salida pequeños (`UserRepositoryPort`, `PasswordEncoderPort`, `TokenProviderPort`, `SessionStorePort`, `LoginNotificationPort`)<br>• En MS-04 `TokenValidatorPort` expone un único método `parseAndValidate(String token)` |
| **KISS** *(Keep It Simple, Stupid)* | Reducir complejidad accidental, eliminar boilerplate y evitar bugs sutiles en queries y mapeos. | • Uso de Java `record` inmutables para todos los modelos de dominio (`User`, `AuthTokens`, `TokenClaims`, `Property`, `AuthenticatedUser`) y DTOs (`RegisterRequest`, `LoginRequest`, `CreatePropertyRequest`, `UpdatePropertyRequest`, `PropertyResponse`)<br>• Métodos de consulta derivados simples en `SpringDataPropertyRepository.java` (4 métodos explícitos) en lugar de Criteria/JPQL dinámicos con `NULL` que fallan en el tipado de parámetros de PostgreSQL<br>• Mapeo explícito en métodos `toEntity`/`toDomain` y `PropertyResponse.fromDomain(...)` sin frameworks de reflexión mágica |

---

## 2. Catálogo de Objetos — `ms-03-identity-auth`

Paquete raíz: `com.roomiesmart.identity` (`services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/`).

### 2.1 Capa de Dominio (`domain` — 100% Java puro)
- **Modelos (`domain.model`):**
  - `User(String id, String email, String passwordHash, String fullName, Role role, Instant createdAt)` *(record)*
  - `Role` *(enum)*: `TENANT`, `LANDLORD`, `ADMIN`
  - `AuthTokens(String accessToken, String refreshToken, String tokenType, long expiresInSeconds)` *(record, factory `bearer(...)`)*
  - `TokenClaims(String userId, String email, Role role, boolean valid)` *(record)*
  - `PasswordPolicy` *(final utility)*: constantes `MIN_LENGTH = 8`, `MAX_LENGTH = 64`, `ALLOWED_SYMBOLS = "@$!%*?&.#_-"`, `PASSWORD_REGEX` y método `validate(String password)`.
- **Excepción (`domain.exception`):**
  - `AuthException`: contiene `code` (`EMAIL_ALREADY_EXISTS`, `INVALID_CREDENTIALS`, `INVALID_TOKEN`, `INVALID_PASSWORD`, `SERVICE_UNAVAILABLE`) y métodos fábrica estáticos.
- **Puerto de entrada (`domain.port.in`):**
  - `AuthUseCase`: `register(...)`, `login(...)`, `validateToken(String)`, `logout(String)`.
- **Puertos de salida (`domain.port.out`):**
  - `UserRepositoryPort`: `save(User)`, `findByEmail(String)`, `existsByEmail(String)`.
  - `PasswordEncoderPort`: `encode(String)`, `matches(String, String)`.
  - `TokenProviderPort`: `generateAccessToken(User)`, `generateRefreshToken(User)`, `parseAndValidate(String)`, `getAccessTokenExpirationSeconds()`, `getRefreshTokenExpirationSeconds()`.
  - `SessionStorePort`: `saveActiveSession(String, String, long)`, `revokeUserSession(String)`, `blacklistAccessToken(String, long)`, `isTokenBlacklisted(String)`.
  - `LoginNotificationPort`: `notifyLogin(String email, String fullName, String role, Instant loginAt)`.

### 2.2 Capa de Aplicación (`application` — 100% Java puro)
- `application.service.AuthService` *(implements `AuthUseCase`)*:
  - Normaliza correos (`trim().toLowerCase(Locale.ROOT)`).
  - En `register`: valida `PasswordPolicy.validate(rawPassword)`, verifica unicidad en `UserRepositoryPort`, encripta clave con `PasswordEncoderPort`, persiste `User` con UUID, emite tokens JWT y guarda sesión en Redis.
  - En `login`: verifica credenciales y hash, emite tokens y dispara `loginNotificationPort.notifyLogin(...)` en modo *best-effort* únicamente tras login exitoso.
  - En `validateToken`: rechaza tokens vacíos o en blacklist de Redis y delega verificación de firma/expiración a `TokenProviderPort`.
  - En `logout`: valida token, agrega el access token a la blacklist en Redis y revoca la sesión activa del usuario.

### 2.3 Capa de Infraestructura (`infrastructure`)
- **Adaptadores de entrada (`infrastructure.adapter.in.rest`):**
  - `AuthController` (`/api/v1/auth`), `HealthPingController` (`/api/v1/auth/ping`), `GlobalExceptionHandler`, `dto.RegisterRequest`, `dto.LoginRequest`.
- **Adaptadores de salida (`infrastructure.adapter.out`):**
  - `persistence.UserJpaEntity`, `persistence.SpringDataUserRepository`, `persistence.JpaUserRepositoryAdapter` (Resilience4j `userRepository`).
  - `redis.RedisSessionStoreAdapter` (prefijos `roomiesmart:session:` y `roomiesmart:blacklist:`, Resilience4j `defaultService` con fail-open controlado ante caída temporal de Redis).
  - `security.BCryptPasswordEncoderAdapter` y `security.JwtTokenProviderAdapter` (JJWT 0.12.6, HS256, claims `sub`, `email`, `role`, `type`).
  - `notification.N8nLoginNotificationAdapter` (`@Async`, `RestClient` con timeouts de 3 s, tolerancia total a fallos mediante `try-catch` + `log.warn`).
- **Configuración (`infrastructure.config`):**
  - `BeanConfiguration` (`@EnableAsync`, bean `BCryptPasswordEncoder`, bean `AuthUseCase`) y `SecurityConfig` (stateless, CSRF deshabilitado, CORS configurable vía `cors.allowed-origins`).

---

## 3. Catálogo de Objetos — `ms-04-property-catalog`

Paquete raíz: `com.roomiesmart.property` (`services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/`).

### 3.1 Capa de Dominio (`domain` — 100% Java puro)
- **Modelos (`domain.model`):**
  - `Property(UUID id, String title, String description, BigDecimal price, String city, String address, int rooms, String ownerId, boolean available, Instant createdAt)` *(record)*
  - `AuthenticatedUser(String userId, String email, String role)` *(record)*
- **Excepción (`domain.exception`):**
  - `PropertyException`: códigos `PROPERTY_NOT_FOUND`, `FORBIDDEN_OPERATION`, `UNAUTHORIZED`, `INVALID_PROPERTY_DATA`, `SERVICE_UNAVAILABLE`.
- **Puerto de entrada (`domain.port.in`):**
  - `PropertyUseCase`: `listProperties(String, BigDecimal)`, `getPropertyById(UUID)`, `createProperty(...)`, `updateProperty(...)`, `deleteProperty(UUID, String)`.
- **Puertos de salida (`domain.port.out`):**
  - `PropertyRepositoryPort`: `save(Property)`, `findById(UUID)`, `findAllFiltered(String, BigDecimal)`, `deleteById(UUID)`.
  - `TokenValidatorPort`: `parseAndValidate(String)`.

### 3.2 Capa de Aplicación (`application` — 100% Java puro)
- `application.service.PropertyService` *(implements `PropertyUseCase`)*:
  - Normaliza filtro opcional `city` y rechaza `maxPrice < 0`.
  - Valida reglas de dominio (`title`, `city`, `address` no vacíos, `price > 0`, `rooms >= 1`, `ownerId` presente).
  - En `updateProperty` y `deleteProperty`, verifica existencia (`PROPERTY_NOT_FOUND`) y propiedad estricta (`existing.ownerId().equals(requesterId)` → si no coincide lanza `FORBIDDEN_OPERATION`).

### 3.3 Capa de Infraestructura (`infrastructure`)
- **Adaptadores de entrada (`infrastructure.adapter.in.rest`):**
  - `PropertyController` (`/api/v1/properties`, valida rol `LANDLORD`/`ADMIN` en escritura como defensa en profundidad), `HealthPingController` (`/api/v1/properties/ping`), `GlobalExceptionHandler`.
  - DTOs: `CreatePropertyRequest`, `UpdatePropertyRequest`, `PropertyResponse`.
- **Adaptadores de salida (`infrastructure.adapter.out`):**
  - `persistence.PropertyJpaEntity`, `persistence.SpringDataPropertyRepository`, `persistence.JpaPropertyRepositoryAdapter` (Resilience4j `propertyRepository`).
  - `security.JwtTokenValidatorAdapter` (valida firma HS256 con la misma `JWT_SECRET` de MS-03, rechaza tokens de tipo `REFRESH` y construye `AuthenticatedUser`).
  - `security.JwtAuthenticationFilter` (`OncePerRequestFilter`, extrae `Bearer` token y registra `ROLE_<ROL>` en `SecurityContextHolder`).
- **Configuración (`infrastructure.config`):**
  - `BeanConfiguration` (bean `PropertyUseCase`) y `SecurityConfig` (stateless, CORS configurable, `hasAnyRole("LANDLORD", "ADMIN")` en `POST`/`PUT`/`DELETE`, `AuthenticationEntryPoint` 401 JSON y `AccessDeniedHandler` 403 JSON).

---

## 4. Contratos de Entrada/Salida (REST API y RBAC)

### 4.1 Endpoints de `ms-03-identity-auth` (`/api/v1/auth`)

| Método | Ruta | Autenticación | Request DTO / Headers | Respuesta exitosa | Errores posibles |
|---|---|---|---|---|---|
| `GET` | `/api/v1/auth/ping` | Público | — | `200 OK` `{ service, status, timestamp }` | — |
| `POST` | `/api/v1/auth/register` | Público | `RegisterRequest`: `email` (`@NotBlank`, `@Email`), `password` (8–64, complejidad `PasswordPolicy`), `fullName` (`@NotBlank`), `role` (`TENANT`\|`LANDLORD`\|`ADMIN`, default `TENANT`) | `201 Created` `AuthTokens` | `400` (`VALIDATION_ERROR` / `INVALID_PASSWORD`), `409` (`EMAIL_ALREADY_EXISTS`), `503` |
| `POST` | `/api/v1/auth/login` | Público | `LoginRequest`: `email` (`@NotBlank`, `@Email`), `password` (`@NotBlank`) | `200 OK` `AuthTokens` | `400` (`VALIDATION_ERROR`), `401` (`INVALID_CREDENTIALS`), `503` |
| `GET` | `/api/v1/auth/validate` | Bearer JWT | Header `Authorization: Bearer <accessToken>` | `200 OK` `TokenClaims` (`userId`, `email`, `role`, `valid`) | `401` (`INVALID_TOKEN`) |
| `POST` | `/api/v1/auth/logout` | Bearer JWT | Header `Authorization: Bearer <accessToken>` | `204 No Content` | `401` (`INVALID_TOKEN`) |

### 4.2 Endpoints de `ms-04-property-catalog` (`/api/v1/properties`)

| Método | Ruta | Acceso / RBAC | Request DTO / Params | Respuesta exitosa | Errores posibles |
|---|---|---|---|---|---|
| `GET` | `/api/v1/properties/ping` | Público | — | `200 OK` `{ service, status, timestamp }` | — |
| `GET` | `/api/v1/properties` | Público / Todos los roles | Query opcionales: `city`, `maxPrice` | `200 OK` `List<PropertyResponse>` (orden `createdAt DESC`) | `400` (`INVALID_PROPERTY_DATA`), `503` |
| `GET` | `/api/v1/properties/{id}` | Público / Todos los roles | Path `id` (`UUID`) | `200 OK` `PropertyResponse` | `400` (`INVALID_PARAMETER`), `404` (`PROPERTY_NOT_FOUND`), `503` |
| `POST` | `/api/v1/properties` | JWT + **`LANDLORD` o `ADMIN`** | `CreatePropertyRequest`: `title` (`<=160`), `description` (`<=2000`), `price` (`>=0.01`), `city` (`<=100`), `address` (`<=255`), `rooms` (`>=1`), `available` | `201 Created` `PropertyResponse` (`ownerId` tomado del claim `sub`) | `400`, `401`, `403` (`FORBIDDEN_OPERATION`), `503` |
| `PUT` | `/api/v1/properties/{id}` | JWT + **`LANDLORD` o `ADMIN`** + dueño (`ownerId`) | Path `id` (`UUID`) + `UpdatePropertyRequest` | `200 OK` `PropertyResponse` | `400`, `401`, `403`, `404`, `503` |
| `DELETE` | `/api/v1/properties/{id}` | JWT + **`LANDLORD` o `ADMIN`** + dueño (`ownerId`) | Path `id` (`UUID`) | `204 No Content` | `400`, `401`, `403`, `404`, `503` |

### 4.3 Matriz RBAC

| Acción | Anónimo | `TENANT` | `LANDLORD` | `ADMIN` |
|---|---|---|---|---|
| Consultar catálogo (`GET /api/v1/properties*`) | Permitido (API) / Bloqueado por guarda UI | Permitido (`200`) | Permitido (`200`) | Permitido (`200`) |
| Publicar propiedad (`POST /api/v1/properties`) | `401 Unauthorized` | `403 Forbidden` | Permitido (`201`) | Permitido (`201`) |
| Editar / Eliminar propiedad propia (`PUT`/`DELETE`) | `401 Unauthorized` | `403 Forbidden` | Permitido (`200`/`204`) | Permitido (`200`/`204`) |
| Editar / Eliminar propiedad de otro usuario | `401 Unauthorized` | `403 Forbidden` | `403 Forbidden` | `403 Forbidden` (regla de `ownerId` en `PropertyService`) |

---

## 5. Esquema de Persistencia (PostgreSQL)

Ambos microservicios comparten la instancia `postgres:16-alpine` (`roomiesmart_db`, `spring.jpa.hibernate.ddl-auto: ${JPA_DDL_AUTO:update}`, `open-in-view: false`), manteniendo desacoplamiento lógico por tabla (sin foreign keys físicas entre microservicios para preservar autonomía de despliegue):

```mermaid
erDiagram
    USERS {
        varchar_64 id PK "UUID en formato String (no updatable)"
        varchar_180 email UK "Unico, normalizado en minusculas"
        varchar_255 password_hash "Hash BCrypt"
        varchar_160 full_name "Nombre completo"
        varchar_30 role "Enum: TENANT | LANDLORD | ADMIN"
        timestamp created_at "Instant UTC (no updatable)"
    }

    PROPERTIES {
        uuid id PK "UUID generado en dominio"
        varchar_160 title "Titulo del anuncio"
        varchar_2000 description "Descripcion opcional"
        numeric_12_2 price "Precio mensual (> 0)"
        varchar_100 city "Ciudad"
        varchar_255 address "Direccion fisica"
        integer rooms "Numero de habitaciones (>= 1)"
        varchar_100 owner_id "Referencia logica a users.id (sub del JWT)"
        boolean available "Disponibilidad actual"
        timestamp created_at "Instant UTC (no updatable)"
    }

    USERS ||--o{ PROPERTIES : "referencia logica (owner_id = users.id)"
```

- **`users`** (`UserJpaEntity.java`): clave primaria `id` (`VARCHAR(64)`), índice único sobre `email` (`VARCHAR(180)`), `password_hash`, `full_name`, `role` (`EnumType.STRING`), `created_at`.
- **`properties`** (`PropertyJpaEntity.java`): clave primaria `id` (`UUID`), `title`, `description`, `price` (`NUMERIC(12,2)`), `city`, `address`, `rooms`, `owner_id` (`VARCHAR(100)`), `available`, `created_at`.

---

## 6. Manejo de Errores y Excepciones del Dominio

Todos los errores de negocio y seguridad responden en formato JSON consistente `{ "error": "<CODE>", "message": "<detalle>", "timestamp": "<ISO-8601>" }` (o `{ "error": "VALIDATION_ERROR", "details": { "<campo>": "<mensaje>" }, "timestamp": "..." }` para errores de DTO):

| Microservicio | Excepción / Manejador | Código interno | HTTP Status |
|---|---|---|---|
| `ms-03` | `AuthException` (`GlobalExceptionHandler`) | `EMAIL_ALREADY_EXISTS` | `409 Conflict` |
| `ms-03` | `AuthException` (`GlobalExceptionHandler`) | `INVALID_PASSWORD` | `400 Bad Request` |
| `ms-03` | `AuthException` (`GlobalExceptionHandler`) | `INVALID_CREDENTIALS`, `INVALID_TOKEN` | `401 Unauthorized` |
| `ms-03` | `AuthException` (`GlobalExceptionHandler`) | `SERVICE_UNAVAILABLE` | `503 Service Unavailable` |
| `ms-04` | `PropertyException` (`GlobalExceptionHandler`) | `PROPERTY_NOT_FOUND` | `404 Not Found` |
| `ms-04` | `PropertyException` / `AccessDeniedHandler` | `FORBIDDEN_OPERATION` | `403 Forbidden` |
| `ms-04` | `PropertyException` / `AuthenticationEntryPoint` | `UNAUTHORIZED` | `401 Unauthorized` |
| `ms-04` | `PropertyException` (`GlobalExceptionHandler`) | `INVALID_PROPERTY_DATA` | `400 Bad Request` |
| `ms-04` | `MethodArgumentTypeMismatchException` | `INVALID_PARAMETER` | `400 Bad Request` |
| `ms-04` | `PropertyException` (`GlobalExceptionHandler`) | `SERVICE_UNAVAILABLE` | `503 Service Unavailable` |
| Ambos | `MethodArgumentNotValidException` | `VALIDATION_ERROR` | `400 Bad Request` |
