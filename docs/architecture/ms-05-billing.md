# Arquitectura de `ms-05-billing`

Microservicio de facturación ACID de rentas y consumos de servicios con API **GraphQL** (`/graphql`) + compatibilidad **REST** (`/api/v1/billing/invoices`), resiliencia HTTP hacia `ms-04-property-catalog` mediante **Resilience4j** (`@Retry`, `@CircuitBreaker`, `@TimeLimiter` + fallback), patrón **Saga Coreografiada** sobre RabbitMQ (confirmación y compensación automática) y trazabilidad distribuida **OpenTelemetry -> Jaeger**.

- **Ruta en el monorepo:** `services/ms-05-billing`
- **Paquete base:** `com.roomiesmart.billing`
- **Puerto interno:** `8085` (enrutado vía `nginx-gateway` en `/graphql`, `/api/v1/billing/*` y `/api/v1/billing/actuator/*`)
- **Stack:** Java 21, Spring Boot 3.3.5, Spring for GraphQL, Spring Data JPA (PostgreSQL), Spring AMQP (RabbitMQ), Resilience4j, Spring Security (JJWT 0.12.6), OpenTelemetry Java Agent 2.10.0

---

## 1. Diagrama de Alto Nivel (C4 — Contexto y Contenedores)

Muestra cómo `ms-05-billing` recibe operaciones GraphQL/REST a través de Cloudflare (443) -> AWS ALB -> Nginx L7, valida propiedades en `ms-04-property-catalog` con Retry/Circuit Breaker, coordina la Saga con `ms-01-iot-ingestion` vía RabbitMQ, persiste en PostgreSQL, exporta trazas OTLP hacia Jaeger y se despliega desde Amazon ECR vía AWS SSM.

```mermaid
flowchart TB
    subgraph Edge["Borde y Balanceo L7"]
        CF["Cloudflare Proxy (HTTPS 443)"]
        ALB["AWS Application Load Balancer (:80)"]
        NGINX["nginx-gateway (:80)<br/>/graphql & /api/v1/billing/* -> :8085"]
    end

    subgraph EC2["AWS EC2 t3.medium (Red Docker: roomiesmart-net)"]
        MS05["ms-05-billing (:8085)<br/>GraphQL + REST + Saga + Resilience4j<br/>OTel Agent v2.10.0"]
        MS04["ms-04-property-catalog (:8084)<br/>Validacion HTTP de propiedad"]
        MS01["ms-01-iot-ingestion (:8081)<br/>Participante Saga IoT"]
        PG[("postgres:16-alpine (:5432)<br/>Tabla: invoices")]
        RMQ["RabbitMQ 3.13 (:5672)<br/>Exchange: roomiesmart.saga.exchange<br/>DLX: roomiesmart.saga.dlx"]
        JAEGER["Jaeger 1.60 (:4318 / :16686)<br/>Trazas distribuidas OTLP"]
    end

    subgraph CICD["Pipeline CI/CD y Entrega sin SSH"]
        GHA["GitHub Actions<br/>ci-pr-quality-gates.yml + cd-deploy.yml"]
        ECR["Amazon ECR<br/>roomiesmart-qa|prod/ms-05-billing"]
        SSM["AWS Systems Manager (SSM)"]
    end

    CF --> ALB --> NGINX
    NGINX -->|"POST /graphql | REST /api/v1/billing/*"| MS05
    MS05 -->|"HTTP + @Retry/@CircuitBreaker/@TimeLimiter"| MS04
    MS05 -->|"JPA ACID"| PG
    MS05 -->|"Pub: billing.invoice.created"| RMQ
    RMQ -->|"Sub: billing.invoice.created"| MS01
    MS01 -->|"Pub: iot.meter.confirmed / rejected"| RMQ
    RMQ -->|"Sub: confirm / compensate"| MS05
    MS05 -.->|"OTLP HTTP :4318"| JAEGER

    GHA -->|"docker push"| ECR
    GHA -->|"aws ssm send-command"| SSM
    SSM -->|"docker compose -f docker-compose.ecr.yml pull & up -d"| EC2
    ECR -->|"docker pull"| MS05
```

---

## 2. Diagrama de Bajo Nivel (C4 — Componentes y Clases en Arquitectura Hexagonal)

Las capas `domain` y `application` son **100% Java puro** sin dependencias de Spring, JPA, GraphQL, RabbitMQ ni Resilience4j.

```mermaid
flowchart LR
    subgraph Inbound["infrastructure.adapter.in"]
        GQL["graphql.BillingGraphQlController<br/>schema.graphqls (Queries & Mutations)"]
        REST["web.BillingRestController<br/>/api/v1/billing/invoices & /ping"]
        MSG_IN["messaging.BillingSagaListener<br/>@RabbitListener confirmed & rejected"]
    end

    subgraph Config["infrastructure.config"]
        SC["SecurityConfig<br/>JWT HS256 + Bean BillingUseCase"]
        RMQC["RabbitMqConfig<br/>TopicExchange + Queues + DLQ"]
    end

    subgraph Application["application.service (Java Puro)"]
        BS["BillingService<br/>createInvoice, confirmInvoice,<br/>compensateInvoice, markInvoicePaid"]
    end

    subgraph Domain["domain (Java Puro)"]
        direction TB
        PIN["port.in<br/>BillingUseCase"]
        MODEL["model<br/>Invoice | InvoiceStatus<br/>SagaEvents (records)"]
        EXC["exception<br/>BillingException"]
        POUT1["port.out: InvoiceRepositoryPort"]
        POUT2["port.out: PropertyValidationPort"]
        POUT3["port.out: SagaEventPublisherPort"]
    end

    subgraph Outbound["infrastructure.adapter.out"]
        JPA["persistence.JpaInvoiceRepositoryAdapter<br/>+ SpringDataInvoiceRepository<br/>+ InvoiceJpaEntity (tabla invoices)"]
        HTTP["http.PropertyCatalogClientAdapter<br/>@Retry + @CircuitBreaker + @TimeLimiter<br/>+ fallback controlado"]
        MSG_OUT["messaging.RabbitSagaEventPublisher<br/>RabbitTemplate -> saga.exchange"]
    end

    SC --> GQL
    SC --> REST
    GQL --> PIN
    REST --> PIN
    MSG_IN --> PIN
    SC -.->|"instancia"| BS
    BS -.->|"implements"| PIN
    BS --> MODEL
    BS --> EXC
    BS --> POUT1
    BS --> POUT2
    BS --> POUT3

    JPA -.->|"implements"| POUT1
    HTTP -.->|"implements"| POUT2
    MSG_OUT -.->|"implements"| POUT3
    RMQC -.-> MSG_IN
    RMQC -.-> MSG_OUT
```

---

## 3. Mapa de Trazabilidad en Código (Patrones y SOLID)

| Patrón / Principio | Aplicación concreta | Archivo exacto en el repositorio |
|---|---|---|
| **Arquitectura Hexagonal (Núcleo Puro)** | Modelo `Invoice` inmutable (`record`) y máquina de estados `PENDING -> CONFIRMED / COMPENSATED / PAID` sin dependencias de frameworks. | `services/ms-05-billing/src/main/java/com/roomiesmart/billing/domain/model/Invoice.java` |
| **SRP** *(Single Responsibility)* | Separación estricta entre controladores GraphQL, REST, listener AMQP, cliente HTTP resiliente y persistencia JPA. | `services/ms-05-billing/src/main/java/com/roomiesmart/billing/infrastructure/adapter/in/graphql/BillingGraphQlController.java`<br>`services/ms-05-billing/src/main/java/com/roomiesmart/billing/infrastructure/adapter/out/http/PropertyCatalogClientAdapter.java` |
| **DIP** *(Dependency Inversion)* | `BillingService` depende únicamente de `InvoiceRepositoryPort`, `PropertyValidationPort` y `SagaEventPublisherPort`; ensamblado en `SecurityConfig`. | `services/ms-05-billing/src/main/java/com/roomiesmart/billing/application/service/BillingService.java` |
| **OCP** *(Open/Closed)* | Reemplazar RabbitMQ por Amazon SQS/EventBridge o cambiar GraphQL por gRPC solo requiere nuevos adaptadores sin modificar `BillingService`. | `services/ms-05-billing/src/main/java/com/roomiesmart/billing/domain/port/out/SagaEventPublisherPort.java` |
| **Saga Coreografiada + Compensación** | Emite `billing.invoice.created` en estado `PENDING`; al recibir `iot.meter.rejected`, ejecuta compensación pasando a `COMPENSATED` con `compensationReason`. | `services/ms-05-billing/src/main/java/com/roomiesmart/billing/infrastructure/adapter/in/messaging/BillingSagaListener.java` |
| **Resilience4j (Retry + CircuitBreaker + TimeLimiter)** | Protege llamadas síncronas a `ms-04-property-catalog` con backoff exponencial, circuit breaker (`propertyCatalog`) y fallback controlado. | `services/ms-05-billing/src/main/java/com/roomiesmart/billing/infrastructure/adapter/out/http/PropertyCatalogClientAdapter.java` |
