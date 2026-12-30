# Arquitectura de RoomieSmart AWS Lake

Índice central de documentación técnica, diseño del sistema, diseño orientado a objetos y diagramas de arquitectura (Alto Nivel y Bajo Nivel) del monorepo **`roomiesmart-aws-lake`**.

---

## Documentos Principales

| Documento | Alcance | Enlace |
|---|---|---|
| **System Design Document (SDD)** | Arquitectura global, 4 microservicios operativos, Keycloak/OpenLDAP, OpenTelemetry/Jaeger, RabbitMQ (AMQP+MQTT), Terraform (ALB, Bastion, ECR, S3), Cloudflare 443, Turborepo y ADRs | [docs/SDD.md](../SDD.md) |
| **Object Design Document (ODD)** | Principios SOLID/KISS con rutas reales en los 4 MS, catálogo de dominio/puertos/adaptadores, contratos REST/GraphQL/MQTT/Saga, RBAC y esquema PostgreSQL | [docs/ODD.md](../ODD.md) |
| **Arquitectura MS-03 (`ms-03-identity-auth`)** | Diagramas C4 de Alto Nivel y Bajo Nivel (Hexagonal), JWT, Redis, PostgreSQL, n8n, OTel/Jaeger y trazabilidad SOLID | [docs/architecture/ms-03-identity-auth.md](./ms-03-identity-auth.md) |
| **Arquitectura MS-04 (`ms-04-property-catalog`)** | Diagramas C4 de Alto Nivel y Bajo Nivel (Hexagonal), JWT stateless, RBAC, PostgreSQL, OTel/Jaeger y trazabilidad SOLID | [docs/architecture/ms-04-property-catalog.md](./ms-04-property-catalog.md) |
| **Arquitectura MS-05 (`ms-05-billing`)** | Diagramas C4 de Alto Nivel y Bajo Nivel (Hexagonal), GraphQL + REST, Resilience4j (Retry/CB/TimeLimiter), Saga Coreografiada y trazabilidad SOLID | [docs/architecture/ms-05-billing.md](./ms-05-billing.md) |
| **Arquitectura MS-01 (`ms-01-iot-ingestion`)** | Diagramas C4 de Alto Nivel y Bajo Nivel (Hexagonal), Eclipse Paho MQTT + REST, umbrales CRITICAL, Participante Saga y trazabilidad SOLID | [docs/architecture/ms-01-iot-ingestion.md](./ms-01-iot-ingestion.md) |

---

## Vista Global del Monorepo (Turborepo + 4 Microservicios Java)

El monorepo combina workspaces JavaScript/TypeScript orquestados con **Turborepo** (`package.json` raíz + `turbo.json`) y 4 microservicios operativos en Java 21 / Spring Boot 3 dentro de `services/`:

```mermaid
flowchart TB
    ROOT["roomiesmart-aws-lake (Monorepo)<br/>package.json + turbo.json"]

    subgraph JS["Workspaces Node/JS (Turborepo)"]
        FE["frontend<br/>(roomiesmart-frontend)"]
        DESK["clients/desktop<br/>(roomiesmart-desktop)"]
        MOB["clients/mobile<br/>(roomiesmart-mobile)"]
        TF["tests/functional<br/>(roomiesmart-functional-tests)"]
        TE["tests/e2e<br/>(roomiesmart-e2e-tests)"]
    end

    subgraph JAVA["Microservicios Operativos (Java 21 / Hexagonal / OTel)"]
        MS03["services/ms-03-identity-auth (:8083)<br/>JWT + Redis + Postgres + n8n"]
        MS04["services/ms-04-property-catalog (:8084)<br/>Catalogo + RBAC + Postgres"]
        MS05["services/ms-05-billing (:8085)<br/>GraphQL + Resilience4j + Saga"]
        MS01["services/ms-01-iot-ingestion (:8081)<br/>MQTT + REST + Saga Participant"]
    end

    subgraph PLATFORM["Seguridad, Observabilidad, Infraestructura & CI/CD"]
        SEC["Keycloak 25 + OpenLDAP 1.5<br/>(infrastructure/identity/)"]
        OBS["OpenTelemetry v2.10.0 + Jaeger 1.60<br/>RabbitMQ 3.13 (AMQP + MQTT)"]
        TFM["infrastructure/terraform<br/>(ALB, Bastion, EC2 t3.medium, 5 ECR, S3, API GW)"]
        GHA[".github/workflows<br/>(ci-pr-quality-gates, cd-deploy, gitops-terraform, release-semver)"]
    end

    ROOT --> JS
    ROOT -.->|"coexiste en monorepo"| JAVA
    ROOT -.->|"coexiste en monorepo"| PLATFORM
```

---

## Roadmap hacia Microservicios Analíticos y de IA

1. **`ms-08-datalake-etl`:** transformación y particionado de telemetría de `ms-01` hacia formato columnar **Parquet** (*Silver/Gold*) en el bucket S3 `roomiesmart-datalake-<env>-<account_id>`.
2. **`ms-02-analytics`:** analítica histórica de consumo y ocupación sobre Amazon Athena / Glue.
3. **`ms-06-ai-orchestrator`:** integración serverless con **Amazon Bedrock** para recomendaciones inteligentes de roommate matching y resúmenes operativos.
4. **`ms-07-notifications` / `ms-09-audit-ledger` / `ms-10-reporting-n8n`:** desacoplamiento de notificaciones multicanal, auditoría inmutable y automatizaciones extendidas sobre n8n.
