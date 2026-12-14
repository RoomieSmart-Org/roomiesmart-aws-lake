# Arquitectura de RoomieSmart AWS Lake

Índice central de documentación técnica, diseño del sistema, diseño orientado a objetos y diagramas de arquitectura (Alto Nivel y Bajo Nivel) del monorepo **`roomiesmart-aws-lake`**.

---

## Documentos Principales

| Documento | Alcance | Enlace |
|---|---|---|
| **System Design Document (SDD)** | Arquitectura global del sistema, descomposición en subsistemas, Monorepo con Turborepo, AWS (EC2, ECR, SSM, S3), Quality Gates y ADRs | [docs/SDD.md](../SDD.md) |
| **Object Design Document (ODD)** | Principios SOLID/KISS en código real, catálogo de dominio/puertos/adaptadores, contratos REST, RBAC, esquema PostgreSQL y excepciones | [docs/ODD.md](../ODD.md) |
| **Arquitectura MS-03 (`ms-03-identity-auth`)** | Diagramas C4 de Alto Nivel y Bajo Nivel (Hexagonal), Redis, PostgreSQL, n8n y mapa de trazabilidad SOLID | [docs/architecture/ms-03-identity-auth.md](./ms-03-identity-auth.md) |
| **Arquitectura MS-04 (`ms-04-property-catalog`)** | Diagramas C4 de Alto Nivel y Bajo Nivel (Hexagonal), JWT stateless, RBAC, PostgreSQL y mapa de trazabilidad SOLID | [docs/architecture/ms-04-property-catalog.md](./ms-04-property-catalog.md) |

---

## Vista Global del Monorepo (Turborepo + Microservicios Java)

El monorepo combina una capa de workspaces JavaScript/TypeScript orquestada con **Turborepo** (`package.json` raíz + `turbo.json`) y microservicios Java 21 / Maven independientes dentro de `services/`:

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

    subgraph JAVA["Microservicios Backend (Java 21 / Maven)"]
        MS03["services/ms-03-identity-auth (:8083)<br/>COMPLETADO"]
        MS04["services/ms-04-property-catalog (:8084)<br/>COMPLETADO"]
        ROAD["Roadmap: ms-01-iot-ingestion,<br/>ms-08-datalake-etl, ms-06-ai-orchestrator..."]
    end

    subgraph INFRA["Infraestructura, QA y CI/CD"]
        TFM["infrastructure/terraform<br/>(EC2, SG, ECR, LabInstanceProfile)"]
        N8N["infrastructure/n8n<br/>(login-alert-workflow.json)"]
        K6["tests/load/load-test.js (k6)"]
        GHA[".github/workflows/ci-cd-prod.yml"]
    end

    ROOT --> JS
    ROOT -.->|"coexiste en monorepo"| JAVA
    ROOT -.->|"coexiste en monorepo"| INFRA
```

---

## Roadmap hacia los Siguientes Microservicios

Las carpetas `services/ms-01-iot-ingestion` a `services/ms-10-reporting-n8n` reservan la estructura del ecosistema completo siguiendo exactamente la misma Arquitectura Hexagonal estricta establecida por `ms-03` y `ms-04`:

1. **`ms-01-iot-ingestion`:** ingesta de telemetría IoT (sensores de consumo eléctrico/agua y accesos inteligentes) hacia zona *Raw/Bronze* del Data Lake en Amazon S3.
2. **`ms-08-datalake-etl`:** transformación y particionado hacia formato columnar **Parquet** (*Silver/Gold*) en Amazon S3 para analítica histórica (`ms-02-analytics`) y facturación (`ms-05-billing`).
3. **`ms-06-ai-orchestrator`:** integración con **Amazon Bedrock** para recomendaciones inteligentes de roommate matching y resúmenes operativos apoyados en datos del lago.
4. **`ms-07-notifications` / `ms-09-audit-ledger` / `ms-10-reporting-n8n`:** desacoplamiento de notificaciones multicanal, auditoría inmutable y automatizaciones extendidas sobre n8n.
