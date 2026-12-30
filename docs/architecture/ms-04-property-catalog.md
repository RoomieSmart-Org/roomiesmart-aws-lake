# Arquitectura de `ms-04-property-catalog`

Microservicio de catálogo y gestión de propiedades inmobiliarias con persistencia en PostgreSQL, validación stateless de JWT compartida con `ms-03-identity-auth` y control de acceso basado en roles (RBAC: solo `LANDLORD` y `ADMIN` pueden crear, editar o eliminar; `TENANT` tiene acceso de solo lectura).

- **Ruta en el monorepo:** `services/ms-04-property-catalog`
- **Paquete base:** `com.roomiesmart.property`
- **Puerto interno:** `8084` (expuesto externamente vía `nginx-gateway` en `/api/v1/properties` y `/api/v1/properties/*`)
- **Stack:** Java 21, Spring Boot 3.3.5, Spring Security (JWT stateless + RBAC), Spring Data JPA (PostgreSQL), Resilience4j, JJWT 0.12.6

---

## 1. Diagrama de Alto Nivel (C4 — Contexto y Contenedores)

Muestra el flujo completo desde los clientes hacia `nginx-gateway`, la validación criptográfica del JWT emitido por `ms-03-identity-auth` (clave Base64 compartida `JWT_SECRET`), la persistencia en PostgreSQL y la entrega automatizada vía Amazon ECR y AWS SSM.

```mermaid
flowchart TB
    subgraph Clients["Clientes Multiplataforma"]
        WEB["Web SPA (React + Vite)<br/>frontend/"]
        DESK["Desktop App (Electron Portable)<br/>clients/desktop/"]
        MOB["Mobile App (Capacitor Android)<br/>clients/mobile/"]
    end

    subgraph EC2["AWS EC2 t3.medium (Ubuntu 24.04 — Red Docker: roomiesmart-net)"]
        NGINX["nginx-gateway (:80)<br/>Cloudflare 443 -> ALB -> Nginx<br/>/api/v1/properties* -> :8084"]
        MS03["ms-03-identity-auth (:8083)<br/>Emisor de JWT HS256<br/>(claims: sub, email, role, type)"]
        MS04["ms-04-property-catalog (:8084)<br/>Spring Boot 3 / Java 21<br/>Validacion JWT + RBAC + OTel v2.10.0"]
        MS05["ms-05-billing (:8085)<br/>Valida propiedades con Resilience4j"]
        PG[("postgres:16-alpine (:5432)<br/>Tabla: properties<br/>Volumen: postgres_data")]
        JAEGER["Jaeger 1.60 (:4318 / :16686)<br/>Trazas distribuidas OTLP"]
    end

    subgraph CICD["Pipeline CI/CD y Entrega sin SSH"]
        GHA["GitHub Actions<br/>ci-pr-quality-gates.yml + cd-deploy.yml"]
        ECR["Amazon ECR<br/>roomiesmart-qa|prod/ms-04-property-catalog<br/>(:env-sha, :env-latest, :vX.Y.Z)"]
        SSM["AWS Systems Manager (SSM)<br/>AWS-RunShellScript (Zero-SSH)"]
    end

    WEB -->|"Bearer JWT + REST"| NGINX
    DESK -->|"Bearer JWT + REST"| NGINX
    MOB -->|"Bearer JWT + REST"| NGINX

    NGINX -->|"POST /api/v1/auth/login"| MS03
    NGINX -->|"GET/POST/PUT/DELETE /api/v1/properties*"| MS04
    MS05 -->|"GET /api/v1/properties/{id} (Retry + CB)"| MS04
    MS03 -.->|"Secreto compartido JWT_SECRET<br/>(validacion stateless)"| MS04
    MS04 -->|"JPA / JDBC (Resilience4j)"| PG
    MS04 -.->|"OTLP HTTP :4318"| JAEGER

    GHA -->|"docker push"| ECR
    GHA -->|"aws ssm send-command"| SSM
    SSM -->|"docker compose -f docker-compose.ecr.yml pull & up -d"| EC2
    ECR -->|"docker pull"| MS04
```

---

## 2. Diagrama de Bajo Nivel (C4 — Componentes y Clases en Arquitectura Hexagonal)

Refleja las clases reales de `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/`, preservando `domain` y `application` como **100% Java puro** y aplicando defensa en profundidad para RBAC tanto en `SecurityConfig` + `JwtAuthenticationFilter` como en `PropertyController` y verificación de propiedad (`ownerId`) en `PropertyService`.

```mermaid
flowchart LR
    subgraph SecurityFilter["Seguridad HTTP (infrastructure)"]
        SC["SecurityConfig<br/>hasAnyRole('LANDLORD','ADMIN')<br/>EntryPoint 401 + DeniedHandler 403"]
        JAF["JwtAuthenticationFilter<br/>OncePerRequestFilter<br/>ROLE_LANDLORD / ROLE_TENANT / ROLE_ADMIN"]
    end

    subgraph Inbound["infrastructure.adapter.in.rest"]
        PC["PropertyController<br/>/api/v1/properties"]
        HPC["HealthPingController<br/>GET /api/v1/properties/ping"]
        GEH["GlobalExceptionHandler<br/>400 / 401 / 403 / 404 / 503"]
        DTOS["DTOs: CreatePropertyRequest,<br/>UpdatePropertyRequest, PropertyResponse"]
    end

    subgraph Config["infrastructure.config"]
        BC["BeanConfiguration<br/>Wiring PropertyUseCase"]
    end

    subgraph Application["application.service (Java Puro)"]
        PS["PropertyService<br/>Validacion de dominio +<br/>Control de ownerId"]
    end

    subgraph Domain["domain (Java Puro)"]
        direction TB
        PIN["port.in<br/>PropertyUseCase"]
        MODEL["model<br/>Property | AuthenticatedUser"]
        EXC["exception<br/>PropertyException"]
        POUT1["port.out: PropertyRepositoryPort"]
        POUT2["port.out: TokenValidatorPort"]
    end

    subgraph Outbound["infrastructure.adapter.out"]
        JPA["persistence.JpaPropertyRepositoryAdapter<br/>(CircuitBreaker + Retry)<br/>+ SpringDataPropertyRepository<br/>+ PropertyJpaEntity (tabla properties)"]
        JTV["security.JwtTokenValidatorAdapter<br/>(JJWT 0.12.6 — rechaza REFRESH)"]
    end

    SC --> JAF
    JAF --> POUT2
    JAF -->|"AuthenticationPrincipal"| PC
    PC --> DTOS
    PC --> PIN
    GEH --> EXC
    BC -.->|"instancia"| PS
    PS -.->|"implements"| PIN
    PS --> MODEL
    PS --> EXC
    PS --> POUT1

    JPA -.->|"implements"| POUT1
    JTV -.->|"implements"| POUT2
```

---

## 3. Mapa de Trazabilidad en Código (Patrones y Principios SOLID)

| Categoría | Principio / Patrón | Archivo exacto en el repositorio | Evidencia técnica |
|---|---|---|---|
| Arquitectura | Hexagonal (Puertos y Adaptadores) | `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/domain/port/` | Separa `port/in/PropertyUseCase.java` de `port/out/PropertyRepositoryPort.java` y `TokenValidatorPort.java` en Java puro. |
| Arquitectura | Repository + Query Dispatch | `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/infrastructure/adapter/out/persistence/JpaPropertyRepositoryAdapter.java` | Mapea `Property <-> PropertyJpaEntity` (`@Table(name = "properties")`) y despacha los 4 filtros (`city`, `maxPrice`) hacia `SpringDataPropertyRepository` evitando errores de tipado `NULL` en PostgreSQL. |
| Arquitectura | DTO + Static Factory Mapper | `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/infrastructure/adapter/in/rest/dto/PropertyResponse.java` | Encapsula la proyección HTTP con `PropertyResponse.fromDomain(Property)` y valida entradas en `CreatePropertyRequest` y `UpdatePropertyRequest`. |
| Seguridad | Stateless JWT Filter + RBAC Defensa en Profundidad | `JwtAuthenticationFilter.java`, `SecurityConfig.java` y `PropertyController.java` | Verifica firma HS256 en `JwtTokenValidatorAdapter`, restringe `POST`/`PUT`/`DELETE` a `ROLE_LANDLORD`/`ROLE_ADMIN` en `SecurityConfig` (403 JSON) y valida rol + `ownerId` en controlador y servicio. |
| Resiliencia | Circuit Breaker + Retry + Fallback | `JpaPropertyRepositoryAdapter.java` y `services/ms-04-property-catalog/src/main/resources/application.yml` | Aplica `@CircuitBreaker(name = "propertyRepository")` y `@Retry(name = "propertyRepository")` con fallback `PropertyException.serviceUnavailable(...)` (HTTP 503). |
| **SRP** | Single Responsibility Principle | `PropertyService.java`, `JwtTokenValidatorAdapter.java`, `JwtAuthenticationFilter.java`, `GlobalExceptionHandler.java` | Reglas de negocio de propiedades, parsing JWT, filtro HTTP y mapeo de errores viven en clases independientes. |
| **OCP** | Open/Closed Principle | `PropertyRepositoryPort.java` y `TokenValidatorPort.java` | Permite sustituir la validación JWT local por introspección JWKS/Keycloak o cambiar PostgreSQL por otro motor creando un nuevo adaptador sin alterar `PropertyService`. |
| **LSP** | Liskov Substitution Principle | `JpaPropertyRepositoryAdapter.java` y mocks de `PropertyRepositoryPort` en `PropertyServiceTest.java` | Cualquier implementación de `PropertyRepositoryPort` cumple las mismas postcondiciones de dominio (`Optional<Property>`, lista ordenada) sin romper al consumidor. |
| **ISP** | Interface Segregation Principle | `PropertyRepositoryPort.java` y `TokenValidatorPort.java` | El filtro de seguridad solo depende de `TokenValidatorPort` (1 método) y el caso de uso solo depende de `PropertyRepositoryPort` (4 métodos). |
| **DIP** | Dependency Inversion Principle | `services/ms-04-property-catalog/src/main/java/com/roomiesmart/property/application/service/PropertyService.java` y `BeanConfiguration.java` | `PropertyService` desconoce JPA, Hibernate y Spring; la inyección de `JpaPropertyRepositoryAdapter` ocurre exclusivamente en `BeanConfiguration`. |
