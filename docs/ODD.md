# Object Design Document (ODD) — RoomieSmart (`ms-01`, `ms-03`, `ms-04`, `ms-05`)

- **Microservicios cubiertos:**
  - `services/ms-03-identity-auth` (`com.roomiesmart.identity`, `:8083`)
  - `services/ms-04-property-catalog` (`com.roomiesmart.property`, `:8084`)
  - `services/ms-05-billing` (`com.roomiesmart.billing`, `:8085`)
  - `services/ms-01-iot-ingestion` (`com.roomiesmart.iot`, `:8081`)
- **Estándar:** Java 21 (`record`, `switch` expressions, pattern matching), Spring Boot 3.3.5, Arquitectura Hexagonal estricta (`domain` y `application` 100% Java puro)
- **Documentos relacionados:** [SDD.md](./SDD.md) | [ms-03](./architecture/ms-03-identity-auth.md) | [ms-04](./architecture/ms-04-property-catalog.md) | [ms-05](./architecture/ms-05-billing.md) | [ms-01](./architecture/ms-01-iot-ingestion.md)

---

## 1. Principios SOLID y Patrones de Diseño (Trazabilidad en Código Real)

| Principio / Patrón | Justificación arquitectónica | Implementación exacta en el repositorio |
|---|---|---|
| **SRP** *(Single Responsibility Principle)* | Aislar políticas de dominio, adaptadores de transporte (REST, GraphQL, MQTT, AMQP), persistencia y clientes resilientes para evitar clases monolíticas. | • `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/domain/model/PasswordPolicy.java`<br>• `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/infrastructure/adapter/out/notification/N8nLoginNotificationAdapter.java`<br>• `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/infrastructure/adapter/out/security/JwtTokenValidatorAdapter.java`<br>• `services/ms-05-billing/src/main/java/com/roomiesmart/billing/infrastructure/adapter/out/http/PropertyCatalogClientAdapter.java`<br>• `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/infrastructure/adapter/in/mqtt/MqttMeterSubscriber.java` |
| **DIP** *(Dependency Inversion Principle)* | Mantener `domain/` y `application/` 100% libres de Spring, JPA, RabbitMQ, Paho, JJWT y Resilience4j, habilitando pruebas unitarias rápidas con Mockito. | • `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/application/service/AuthService.java` (5 puertos `out`)<br>• `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/application/service/PropertyService.java` (`PropertyRepositoryPort`)<br>• `services/ms-05-billing/src/main/java/com/roomiesmart/billing/application/service/BillingService.java` (`InvoiceRepositoryPort`, `PropertyValidationPort`, `SagaEventPublisherPort`)<br>• `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/application/service/IotIngestionService.java` (`MeterReadingRepositoryPort`, `SagaReplyPublisherPort`) |
| **OCP** *(Open/Closed Principle)* | Extender integraciones (Keycloak OIDC/JWKS, AWS SQS, AWS IoT Core, Amazon SES) añadiendo nuevos adaptadores sin modificar los casos de uso. | • `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/domain/port/out/LoginNotificationPort.java`<br>• `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/domain/port/out/TokenValidatorPort.java`<br>• `services/ms-05-billing/src/main/java/com/roomiesmart/billing/domain/port/out/SagaEventPublisherPort.java`<br>• `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/domain/port/out/SagaReplyPublisherPort.java` |
| **ISP & LSP** | Interfaces pequeñas por capacidad y adaptadores intercambiables (JPA/Redis/RabbitMQ vs. dobles de prueba). | • `IotIngestionUseCase.java` separado de `BillingSagaParticipantUseCase.java` en `services/ms-01-iot-ingestion/.../domain/port/in/`<br>• `JpaUserRepositoryAdapter.java` y `JpaInvoiceRepositoryAdapter.java` sustituyen transparentemente mocks en memoria |
| **Saga Coreografiada + Compensación** | Consistencia eventual ACID entre facturación (`ms-05`) y telemetría IoT (`ms-01`) sin bloqueos distribuidos 2PC. | • `services/ms-05-billing/src/main/java/com/roomiesmart/billing/infrastructure/adapter/in/messaging/BillingSagaListener.java`<br>• `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/infrastructure/adapter/in/messaging/IotSagaListener.java` |
| **Retry + Circuit Breaker + TimeLimiter** | Evitar fallos en cascada cuando `ms-04-property-catalog` sufre latencia o indisponibilidad temporal. | • `services/ms-05-billing/src/main/java/com/roomiesmart/billing/infrastructure/adapter/out/http/PropertyCatalogClientAdapter.java` + `services/ms-05-billing/src/main/resources/application.yml` (`propertyCatalog`) |
| **KISS** | Uso de Java `record` inmutables, mapeos explícitos `fromDomain`/`toDomain` y consultas derivadas simples en Spring Data JPA. | • Todos los modelos en `domain/model/` de los 4 microservicios |

---

## 2. Catálogo de Objetos por Microservicio

### 2.1 `ms-03-identity-auth` (`com.roomiesmart.identity`)
- **Dominio (`domain`):** `User`, `Role` (`TENANT`, `LANDLORD`, `ADMIN`), `AuthTokens`, `TokenClaims`, `PasswordPolicy`, `AuthException`; puertos `AuthUseCase`, `UserRepositoryPort`, `PasswordEncoderPort`, `TokenProviderPort`, `SessionStorePort`, `LoginNotificationPort`.
- **Aplicación:** `AuthService` (normalización de correo, `PasswordPolicy`, BCrypt, JWT HS256, blacklist en Redis y notificación `@Async` a n8n).
- **Infraestructura:** `AuthController`, `HealthPingController`, `GlobalExceptionHandler`, `JpaUserRepositoryAdapter` (`users`), `RedisSessionStoreAdapter`, `BCryptPasswordEncoderAdapter`, `JwtTokenProviderAdapter`, `N8nLoginNotificationAdapter`.
- **Integración OIDC/LDAP:** Keycloak 25 (`/auth/realms/roomiesmart`) federado con OpenLDAP (`dc=roomiesmart,dc=local`) coexiste con el flujo JWT actual de `ms-03` sin romper clientes ni pruebas existentes.

### 2.2 `ms-04-property-catalog` (`com.roomiesmart.property`)
- **Dominio (`domain`):** `Property`, `AuthenticatedUser`, `PropertyException`; puertos `PropertyUseCase`, `PropertyRepositoryPort`, `TokenValidatorPort`.
- **Aplicación:** `PropertyService` (filtros `city`/`maxPrice`, validaciones de precio/habitaciones y verificación estricta de `ownerId`).
- **Infraestructura:** `PropertyController`, `HealthPingController`, `GlobalExceptionHandler`, `JpaPropertyRepositoryAdapter` (`properties`), `JwtTokenValidatorAdapter`, `JwtAuthenticationFilter`, `SecurityConfig` (`hasAnyRole("LANDLORD", "ADMIN")` en `POST`/`PUT`/`DELETE`).

### 2.3 `ms-05-billing` (`com.roomiesmart.billing`)
- **Dominio (`domain`):**
  - `Invoice(UUID id, UUID propertyId, String userId, BigDecimal amount, String description, String meterReadingId, InvoiceStatus status, String compensationReason, Instant createdAt, Instant updatedAt)` *(record con transiciones `withStatus(...)` y `compensate(String reason)`)*
  - `InvoiceStatus` *(enum)*: `PENDING`, `CONFIRMED`, `COMPENSATED`, `PAID`
  - `SagaEvents`: `InvoiceCreatedEvent`, `MeterValidationReplyEvent`, `PropertyValidationResult`
  - Puertos: `BillingUseCase`, `InvoiceRepositoryPort`, `PropertyValidationPort`, `SagaEventPublisherPort`.
- **Aplicación:** `BillingService` valida la propiedad vía `PropertyValidationPort`, persiste la factura `PENDING`, publica `billing.invoice.created`, y procesa `confirmInvoice` (`CONFIRMED`), `compensateInvoice` (`COMPENSATED` + `compensationReason`) y `markInvoicePaid` (`PAID`).
- **Infraestructura:** `BillingGraphQlController` + `src/main/resources/graphql/schema.graphqls`, `BillingRestController` (`/api/v1/billing/invoices`, `/ping`), `BillingSagaListener`, `JpaInvoiceRepositoryAdapter` (`invoices`), `PropertyCatalogClientAdapter` (`@Retry`, `@CircuitBreaker`, `@TimeLimiter`), `RabbitSagaEventPublisher`, `RabbitMqConfig` (`roomiesmart.saga.exchange` + `billing.saga.dlq`), `SecurityConfig`.

### 2.4 `ms-01-iot-ingestion` (`com.roomiesmart.iot`)
- **Dominio (`domain`):**
  - `MeterReading(UUID id, UUID propertyId, String deviceId, MeterType meterType, BigDecimal value, String unit, AlertLevel alertLevel, Instant recordedAt)`
  - `MeterType` *(enum)*: `ELECTRICITY`, `WATER`, `TEMPERATURE`
  - `AlertLevel` *(enum)*: `NORMAL`, `WARNING`, `CRITICAL`
  - `BillingInvoiceCreatedEvent`, `MeterValidationResultEvent`
  - Puertos: `IotIngestionUseCase`, `BillingSagaParticipantUseCase`, `MeterReadingRepositoryPort`, `SagaReplyPublisherPort`.
- **Aplicación:** `IotIngestionService` calcula `AlertLevel` por tipo de medidor (`ELECTRICITY >= 500` CRITICAL / `>= 300` WARNING; `WATER >= 50` / `>= 30`; `TEMPERATURE >= 45 || <= 0` / `>= 35 || <= 5`) y en `validateInvoiceForSaga` emite `iot.meter.rejected` ante monto `<= 0`, monto `> 10000`, bandera `ANOMALY`/`CRITICAL`/`FAULT` o alerta `CRITICAL` en las últimas 24 h; en caso contrario emite `iot.meter.confirmed`.
- **Infraestructura:** `MqttMeterSubscriber` (Eclipse Paho v3 sobre `roomiesmart/meters/+/reading` con reconexión automática no bloqueante), `IotReadingController` (`/api/v1/iot/readings`, `/readings/property/{propertyId}`, `/alerts`, `/ping`), `IotSagaListener`, `JpaMeterReadingRepositoryAdapter` (`meter_readings`), `RabbitSagaReplyPublisher`, `RabbitMqConfig` (`iot.saga.dlq`), `SecurityConfig`.

---

## 3. Contratos de APIs, Mensajería y Saga

### 3.1 Endpoints HTTP / GraphQL / OIDC (vía `nginx-gateway :80`)

| Servicio | Protocolo / Ruta | Seguridad | Operación principal |
|---|---|---|---|
| `ms-03` | `POST /api/v1/auth/register`, `POST /login`, `GET /validate`, `POST /logout`, `GET /ping` | Público / Bearer JWT | Registro, autenticación, validación y revocación Redis |
| `ms-04` | `GET/POST/PUT/DELETE /api/v1/properties*`, `GET /ping` | Lectura libre / Escritura JWT `LANDLORD`\|`ADMIN` + `ownerId` | Catálogo de propiedades |
| `ms-05` | `POST /graphql` (`invoices`, `invoiceById`, `invoicesByProperty`, `createInvoice`, `markInvoicePaid`) | Bearer JWT | Consultas y mutaciones GraphQL de facturación |
| `ms-05` | `GET/POST /api/v1/billing/invoices*`, `GET /api/v1/billing/ping`, `GET /api/v1/billing/actuator/circuitbreakers` | Bearer JWT (`/ping` y `/actuator/*` públicos) | REST de facturas y estado de Resilience4j |
| `ms-01` | `POST /api/v1/iot/readings`, `GET /readings/property/{propertyId}`, `GET /alerts`, `GET /ping` | Bearer JWT (`/ping` público) | Ingesta REST de medidores y alertas |
| `keycloak` | `GET /auth/realms/roomiesmart/.well-known/openid-configuration` | OIDC Público | Discovery OIDC / JWKS federado con OpenLDAP |

### 3.2 Contrato de Eventos Saga (RabbitMQ `roomiesmart.saga.exchange`) y MQTT

| Canal / Routing Key | Productor | Consumidor | Payload / Efecto |
|---|---|---|---|
| MQTT `roomiesmart/meters/+/reading` | Sensores IoT | `ms-01` (`MqttMeterSubscriber`) | `{ propertyId, deviceId?, meterType, value, unit?, recordedAt? }` -> persiste `MeterReading` |
| AMQP `billing.invoice.created` | `ms-05` | `ms-01` (`iot.billing.invoice.created.queue`) | `{ invoiceId, propertyId, userId, amount, meterReadingId, occurredAt }` |
| AMQP `iot.meter.confirmed` | `ms-01` | `ms-05` (`billing.meter.confirmed.queue`) | `{ invoiceId, propertyId, confirmed: true, reason, occurredAt }` -> `CONFIRMED` |
| AMQP `iot.meter.rejected` | `ms-01` | `ms-05` (`billing.meter.rejected.queue`) | `{ invoiceId, propertyId, confirmed: false, reason, occurredAt }` -> `COMPENSATED` |

---

## 4. Esquema de Persistencia (PostgreSQL 16)

Los 4 microservicios operan tablas independientes sin claves foráneas físicas entre dominios para preservar despliegue autónomo:

```mermaid
erDiagram
    USERS {
        varchar_64 id PK "UUID String"
        varchar_180 email UK "Unico en minusculas"
        varchar_255 password_hash "BCrypt"
        varchar_160 full_name "Nombre"
        varchar_30 role "TENANT | LANDLORD | ADMIN"
        timestamp created_at "UTC"
    }

    PROPERTIES {
        uuid id PK "UUID"
        varchar_160 title "Titulo"
        numeric_12_2 price "Precio mensual"
        varchar_100 city "Ciudad"
        varchar_100 owner_id "Referencia logica users.id"
        boolean available "Disponible"
        timestamp created_at "UTC"
    }

    INVOICES {
        uuid id PK "UUID"
        uuid property_id "Referencia logica properties.id"
        varchar_100 user_id "Referencia logica users.id"
        numeric_12_2 amount "Monto ACID"
        varchar_24 status "PENDING | CONFIRMED | COMPENSATED | PAID"
        varchar_500 compensation_reason "Motivo si COMPENSATED"
        timestamp created_at "UTC"
    }

    METER_READINGS {
        uuid id PK "UUID"
        uuid property_id "Referencia logica properties.id"
        varchar_120 device_id "ID del medidor MQTT/REST"
        varchar_32 meter_type "ELECTRICITY | WATER | TEMPERATURE"
        numeric_12_3 reading_value "Valor medido"
        varchar_20 alert_level "NORMAL | WARNING | CRITICAL"
        timestamp recorded_at "UTC"
    }

    USERS ||--o{ PROPERTIES : "owner_id"
    PROPERTIES ||--o{ INVOICES : "property_id"
    PROPERTIES ||--o{ METER_READINGS : "property_id"
```
