# Arquitectura de `ms-03-identity-auth`

Microservicio de identidad, registro, autenticación JWT, gestión de sesiones/revocación en Redis, persistencia en PostgreSQL y alertas asíncronas de inicio de sesión mediante n8n.

- **Ruta en el monorepo:** `services/ms-03-identity-auth`
- **Paquete base:** `com.roomiesmart.identity`
- **Puerto interno:** `8083` (expuesto externamente vía `nginx-gateway` en `/api/v1/auth/*`)
- **Stack:** Java 21, Spring Boot 3.3.5, Spring Security, Spring Data JPA (PostgreSQL), Spring Data Redis, Resilience4j, JJWT 0.12.6

---

## 1. Diagrama de Alto Nivel (C4 — Contexto y Contenedores)

Muestra la interacción entre los clientes multiplataforma, el API Gateway Nginx, `ms-03-identity-auth`, sus dependencias de estado y el flujo de entrega de imágenes desde Amazon ECR hacia EC2 vía AWS SSM (sin SSH).

```mermaid
flowchart TB
    subgraph Clients["Clientes Multiplataforma"]
        WEB["Web SPA (React + Vite)<br/>frontend/"]
        DESK["Desktop App (Electron Portable)<br/>clients/desktop/"]
        MOB["Mobile App (Capacitor Android)<br/>clients/mobile/"]
    end

    subgraph EC2["AWS EC2 t3.medium (Ubuntu 24.04 — Red Docker: roomiesmart-net)"]
        NGINX["nginx-gateway (:80)<br/>Cloudflare 443 -> ALB -> Nginx<br/>/api/v1/auth/ -> :8083 | /auth/ -> Keycloak"]
        MS03["ms-03-identity-auth (:8083)<br/>Spring Boot 3 / Java 21<br/>OTel Agent v2.10.0"]
        KC["Keycloak 25 (:8080/auth)<br/>OIDC Realm roomiesmart"]
        LDAP["OpenLDAP 1.5 (:389)<br/>dc=roomiesmart,dc=local"]
        PG[("postgres:16-alpine (:5432)<br/>Tabla: users<br/>Volumen: postgres_data")]
        REDIS[("redis:7-alpine (:6379)<br/>Sesiones y Blacklist JWT")]
        N8N["n8n (:5678)<br/>Webhook /webhook/login-alert<br/>Volumen: n8n_data"]
        JAEGER["Jaeger 1.60 (:4318 / :16686)<br/>Trazas distribuidas OTLP"]
    end

    subgraph CICD["Pipeline CI/CD y Entrega sin SSH"]
        GHA["GitHub Actions<br/>ci-pr-quality-gates.yml + cd-deploy.yml"]
        ECR["Amazon ECR<br/>roomiesmart-qa|prod/ms-03-identity-auth<br/>(:env-sha, :env-latest, :vX.Y.Z)"]
        SSM["AWS Systems Manager (SSM)<br/>AWS-RunShellScript (Zero-SSH)"]
    end

    SMTP["Servidor SMTP Externo<br/>Alertas por Correo"]

    WEB -->|"HTTPS 443 /api/v1/auth/*"| NGINX
    DESK -->|"HTTP/HTTPS /api/v1/auth/*"| NGINX
    MOB -->|"HTTP/HTTPS /api/v1/auth/*"| NGINX

    NGINX -->|"proxy_pass :8083"| MS03
    NGINX -->|"proxy_pass /auth/"| KC
    KC -->|"LDAP User Federation"| LDAP
    MS03 -->|"JPA / JDBC (Resilience4j)"| PG
    MS03 -->|"Sesiones + Blacklist (Resilience4j)"| REDIS
    MS03 -.->|"POST @Async (RestClient 3s)"| N8N
    MS03 -.->|"OTLP HTTP :4318"| JAEGER
    N8N -->|"SMTP"| SMTP

    GHA -->|"docker push"| ECR
    GHA -->|"aws ssm send-command"| SSM
    SSM -->|"docker compose -f docker-compose.ecr.yml pull & up -d"| EC2
    ECR -->|"docker pull"| MS03
```

---

## 2. Diagrama de Bajo Nivel (C4 — Componentes y Clases en Arquitectura Hexagonal)

Las capas `domain` y `application` son **100% Java puro** (sin dependencias ni anotaciones de Spring, JPA, Redis ni JJWT). Todas las dependencias apuntan hacia el núcleo de dominio mediante puertos (`domain.port.in` y `domain.port.out`).

```mermaid
flowchart LR
    subgraph Inbound["infrastructure.adapter.in.rest"]
        AC["AuthController<br/>/api/v1/auth"]
        HPC["HealthPingController<br/>GET /api/v1/auth/ping"]
        GEH["GlobalExceptionHandler<br/>@RestControllerAdvice"]
        DTOS["DTOs: RegisterRequest,<br/>LoginRequest"]
    end

    subgraph Config["infrastructure.config"]
        SC["SecurityConfig<br/>Stateless + CORS"]
        BC["BeanConfiguration<br/>@EnableAsync + Wiring"]
    end

    subgraph Application["application.service (Java Puro)"]
        AS["AuthService"]
    end

    subgraph Domain["domain (Java Puro)"]
        direction TB
        PIN["port.in<br/>AuthUseCase"]
        MODEL["model<br/>User | Role | AuthTokens<br/>TokenClaims | PasswordPolicy"]
        EXC["exception<br/>AuthException"]
        POUT1["port.out: UserRepositoryPort"]
        POUT2["port.out: PasswordEncoderPort"]
        POUT3["port.out: TokenProviderPort"]
        POUT4["port.out: SessionStorePort"]
        POUT5["port.out: LoginNotificationPort"]
    end

    subgraph Outbound["infrastructure.adapter.out"]
        JPA["persistence.JpaUserRepositoryAdapter<br/>+ SpringDataUserRepository<br/>+ UserJpaEntity (tabla users)"]
        BCRYPT["security.BCryptPasswordEncoderAdapter"]
        JWT["security.JwtTokenProviderAdapter<br/>(JJWT 0.12.6 HS256)"]
        RED["redis.RedisSessionStoreAdapter<br/>(CircuitBreaker + Retry)"]
        N8NA["notification.N8nLoginNotificationAdapter<br/>(@Async + RestClient)"]
    end

    AC --> DTOS
    AC --> PIN
    GEH --> EXC
    BC -.->|"instancia"| AS
    AS -.->|"implements"| PIN
    AS --> MODEL
    AS --> EXC
    AS --> POUT1
    AS --> POUT2
    AS --> POUT3
    AS --> POUT4
    AS --> POUT5

    JPA -.->|"implements"| POUT1
    BCRYPT -.->|"implements"| POUT2
    JWT -.->|"implements"| POUT3
    RED -.->|"implements"| POUT4
    N8NA -.->|"implements"| POUT5
```

---

## 3. Mapa de Trazabilidad en Código (Patrones y Principios SOLID)

| Categoría | Principio / Patrón | Archivo exacto en el repositorio | Evidencia técnica |
|---|---|---|---|
| Arquitectura | Hexagonal (Puertos y Adaptadores) | `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/domain/port/` | Separa `port/in/AuthUseCase.java` de 5 puertos `port/out/*Port.java` sin anotaciones de framework. |
| Arquitectura | Repository + Mapper | `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/infrastructure/adapter/out/persistence/JpaUserRepositoryAdapter.java` | Traduce entre `User` (record de dominio) y `UserJpaEntity` (`@Table(name = "users")`) delegando en `SpringDataUserRepository`. |
| Arquitectura | DTO + Bean Validation | `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/infrastructure/adapter/in/rest/dto/RegisterRequest.java` | Desacopla el contrato HTTP del modelo `User` y valida formato con `@Email`, `@Size` y `@Pattern`. |
| Resiliencia | Circuit Breaker + Retry + Fallback | `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/infrastructure/adapter/out/redis/RedisSessionStoreAdapter.java` y `JpaUserRepositoryAdapter.java` | Protege llamadas a Redis y PostgreSQL con `@CircuitBreaker` y `@Retry` de Resilience4j. |
| **SRP** | Single Responsibility Principle | `PasswordPolicy.java`, `JwtTokenProviderAdapter.java`, `N8nLoginNotificationAdapter.java`, `GlobalExceptionHandler.java` | Cada clase tiene una única razón de cambio: política de contraseñas, firma JWT, webhook n8n o traducción HTTP de errores. |
| **OCP** | Open/Closed Principle | `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/domain/port/out/LoginNotificationPort.java` | Se integró n8n creando `N8nLoginNotificationAdapter` sin acoplar `AuthService` a HTTP ni a n8n; se puede cambiar por SES/SNS sin tocar el dominio. |
| **LSP** | Liskov Substitution Principle | `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/infrastructure/adapter/out/persistence/JpaUserRepositoryAdapter.java` | Reemplazó transparentemente a `InMemoryUserRepositoryAdapter` cumpliendo el mismo contrato `UserRepositoryPort` sin modificar `AuthService`. |
| **ISP** | Interface Segregation Principle | `UserRepositoryPort.java`, `PasswordEncoderPort.java`, `TokenProviderPort.java`, `SessionStorePort.java`, `LoginNotificationPort.java` | Cinco puertos pequeños y cohesivos en lugar de una interfaz monolítica de infraestructura. |
| **DIP** | Dependency Inversion Principle | `services/ms-03-identity-auth/src/main/java/com/roomiesmart/identity/application/service/AuthService.java` y `BeanConfiguration.java` | `AuthService` depende exclusivamente de abstracciones del dominio; Spring realiza la inyección de implementaciones concretas únicamente en `BeanConfiguration`. |
