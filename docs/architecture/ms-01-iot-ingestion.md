# Arquitectura de `ms-01-iot-ingestion`

Microservicio de ingesta de telemetría IoT de medidores inteligentes (`ELECTRICITY`, `WATER`, `TEMPERATURE`) vía **MQTT** (Eclipse Paho v3 sobre RabbitMQ MQTT `:1883`) y **REST** (`/api/v1/iot/*`), evaluación automática de umbrales (`NORMAL`, `WARNING`, `CRITICAL`), participante de la **Saga Coreografiada** con `ms-05-billing` y trazabilidad distribuida **OpenTelemetry -> Jaeger**.

- **Ruta en el monorepo:** `services/ms-01-iot-ingestion`
- **Paquete base:** `com.roomiesmart.iot`
- **Puerto interno:** `8081` (enrutado vía `nginx-gateway` en `/api/v1/iot/*`)
- **Stack:** Java 21, Spring Boot 3.3.5, Eclipse Paho MQTT v3, Spring Data JPA (PostgreSQL), Spring AMQP (RabbitMQ), Spring Security (JJWT 0.12.6), OpenTelemetry Java Agent 2.10.0

---

## 1. Diagrama de Alto Nivel (C4 — Contexto y Contenedores)

Muestra la ingesta dual desde sensores IoT (MQTT `roomiesmart/meters/+/reading`) y clientes HTTP (Cloudflare -> ALB -> Nginx), la validación de facturas recibidas en la Saga de facturación, la persistencia en PostgreSQL, las trazas hacia Jaeger y la entrega desde Amazon ECR vía AWS SSM.

```mermaid
flowchart TB
    subgraph Sources["Fuentes de Telemetria y Clientes"]
        SENS["Medidores Inteligentes IoT<br/>(Agua, Luz, Temperatura)"]
        EDGE["Cloudflare (443) -> AWS ALB -> Nginx L7<br/>/api/v1/iot/* -> :8081"]
    end

    subgraph EC2["AWS EC2 t3.medium (Red Docker: roomiesmart-net)"]
        RMQ["RabbitMQ 3.13<br/>MQTT :1883 + AMQP :5672<br/>Exchange: roomiesmart.saga.exchange"]
        MS01["ms-01-iot-ingestion (:8081)<br/>Paho MQTT + REST + Saga Participant<br/>OTel Agent v2.10.0"]
        MS05["ms-05-billing (:8085)<br/>Publicador billing.invoice.created"]
        PG[("postgres:16-alpine (:5432)<br/>Tabla: meter_readings")]
        JAEGER["Jaeger 1.60 (:4318 / :16686)<br/>Trazas distribuidas OTLP"]
    end

    subgraph CICD["Pipeline CI/CD y Entrega sin SSH"]
        GHA["GitHub Actions<br/>ci-pr-quality-gates.yml + cd-deploy.yml"]
        ECR["Amazon ECR<br/>roomiesmart-qa|prod/ms-01-iot-ingestion"]
        SSM["AWS Systems Manager (SSM)"]
    end

    SENS -->|"MQTT Pub: roomiesmart/meters/+/reading"| RMQ
    RMQ -->|"MQTT Sub (Paho v3)"| MS01
    EDGE -->|"REST /api/v1/iot/*"| MS01
    MS01 -->|"JPA / JDBC"| PG

    MS05 -->|"AMQP: billing.invoice.created"| RMQ
    RMQ -->|"AMQP Queue: iot.billing.invoice.created.queue"| MS01
    MS01 -->|"AMQP: iot.meter.confirmed / iot.meter.rejected"| RMQ
    RMQ -->|"Saga Reply"| MS05
    MS01 -.->|"OTLP HTTP :4318"| JAEGER

    GHA -->|"docker push"| ECR
    GHA -->|"aws ssm send-command"| SSM
    SSM -->|"docker compose -f docker-compose.ecr.yml pull & up -d"| EC2
    ECR -->|"docker pull"| MS01
```

---

## 2. Diagrama de Bajo Nivel (C4 — Componentes y Clases en Arquitectura Hexagonal)

El núcleo de dominio (`domain`) y el caso de uso (`application`) son **100% Java puro**, desacoplados completamente de Paho MQTT, RabbitMQ, Spring Security y JPA.

```mermaid
flowchart LR
    subgraph Inbound["infrastructure.adapter.in"]
        MQTT["mqtt.MqttMeterSubscriber<br/>Paho MqttClient + Auto-Reconnect<br/>roomiesmart/meters/+/reading"]
        REST["web.IotReadingController<br/>POST /readings | GET /property/{id}<br/>GET /alerts | GET /ping"]
        SAGA_IN["messaging.IotSagaListener<br/>@RabbitListener billing.invoice.created"]
    end

    subgraph Config["infrastructure.config"]
        SC["SecurityConfig<br/>JWT HS256 + Bean IotIngestionService"]
        RMQC["RabbitMqConfig<br/>TopicExchange + Queue + DLQ"]
    end

    subgraph Application["application.service (Java Puro)"]
        SVC["IotIngestionService<br/>evaluateAlertLevel (NORMAL/WARNING/CRITICAL)<br/>validateInvoiceForSaga"]
    end

    subgraph Domain["domain (Java Puro)"]
        direction TB
        PIN1["port.in: IotIngestionUseCase"]
        PIN2["port.in: BillingSagaParticipantUseCase"]
        MODEL["model<br/>MeterReading | MeterType | AlertLevel<br/>BillingInvoiceCreatedEvent<br/>MeterValidationResultEvent"]
        POUT1["port.out: MeterReadingRepositoryPort"]
        POUT2["port.out: SagaReplyPublisherPort"]
    end

    subgraph Outbound["infrastructure.adapter.out"]
        JPA["persistence.JpaMeterReadingRepositoryAdapter<br/>+ SpringDataMeterReadingRepository<br/>+ MeterReadingJpaEntity (meter_readings)"]
        SAGA_OUT["messaging.RabbitSagaReplyPublisher<br/>iot.meter.confirmed / iot.meter.rejected"]
    end

    SC --> REST
    MQTT --> PIN1
    REST --> PIN1
    SAGA_IN --> PIN2
    SC -.->|"instancia"| SVC
    SVC -.->|"implements"| PIN1
    SVC -.->|"implements"| PIN2
    SVC --> MODEL
    SVC --> POUT1
    SVC --> POUT2

    JPA -.->|"implements"| POUT1
    SAGA_OUT -.->|"implements"| POUT2
    RMQC -.-> SAGA_IN
    RMQC -.-> SAGA_OUT
```

---

## 3. Mapa de Trazabilidad en Código (Patrones y SOLID)

| Patrón / Principio | Aplicación concreta | Archivo exacto en el repositorio |
|---|---|---|
| **Arquitectura Hexagonal (Núcleo Puro)** | `MeterReading`, `MeterType`, `AlertLevel` y eventos Saga definidos como `record`/`enum` puros sin anotaciones de infraestructura. | `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/domain/model/MeterReading.java` |
| **SRP** *(Single Responsibility)* | `MqttMeterSubscriber` gestiona conexión/reintentos Paho y parseo JSON; `IotReadingController` atiende HTTP; `IotIngestionService` concentra reglas de umbrales y Saga. | `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/infrastructure/adapter/in/mqtt/MqttMeterSubscriber.java` |
| **ISP** *(Interface Segregation)* | Puertos de entrada separados: `IotIngestionUseCase` (telemetría) y `BillingSagaParticipantUseCase` (validación Saga), evitando acoplar MQTT/REST a eventos de facturación. | `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/domain/port/in/IotIngestionUseCase.java`<br>`services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/domain/port/in/BillingSagaParticipantUseCase.java` |
| **DIP** *(Dependency Inversion)* | `IotIngestionService` depende solo de `MeterReadingRepositoryPort` y `SagaReplyPublisherPort`. | `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/application/service/IotIngestionService.java` |
| **OCP** *(Open/Closed)* | Permite agregar un adaptador hacia AWS IoT Core o Amazon Kinesis/S3 Data Lake implementando un puerto de salida sin modificar el caso de uso. | `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/domain/port/out/MeterReadingRepositoryPort.java` |
| **Saga Participant (Rechazo/Confirmación)** | Rechaza facturas si `amount <= 0`, `amount > 10000`, existe alerta `CRITICAL` en las últimas 24 h o bandera `ANOMALY`, emitiendo `iot.meter.rejected`. | `services/ms-01-iot-ingestion/src/main/java/com/roomiesmart/iot/application/service/IotIngestionService.java` |
