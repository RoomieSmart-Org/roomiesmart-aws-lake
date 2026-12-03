# System Design Document (SDD) — RoomieSmart AWS Lake

- **Proyecto:** RoomieSmart AWS Lake (`roomiesmart-aws-lake`)
- **Arquitectura:** Microservicios con Arquitectura Hexagonal estricta + Monorepo orquestado con Turborepo
- **Plataforma Cloud:** Amazon Web Services (EC2, ECR, SSM, S3, Terraform)
- **Documentos relacionados:** [ODD.md](./ODD.md) | [docs/architecture/README.md](./architecture/README.md)

---

## 1. Propósito y Alcance

**RoomieSmart** es una plataforma cloud-native para la gestión inteligente de vivienda compartida y catálogo de propiedades, diseñada para operar con múltiples clientes (Web, Desktop y Mobile) sobre una arquitectura de microservicios desacoplados, con seguridad basada en JWT/RBAC, automatización de notificaciones por eventos y una base extensible hacia analítica en Data Lake e IA generativa en AWS.

### Alcance actual implementado en producción
- **Identidad y Autenticación (`ms-03-identity-auth`):** registro con política estricta de contraseñas, login con BCrypt y emisión de tokens JWT (JJWT 0.12.6), validación y revocación/blacklist de sesiones en Redis, persistencia en PostgreSQL y alertas asíncronas de login vía n8n.
- **Catálogo de Propiedades (`ms-04-property-catalog`):** consulta pública/autenticada con filtros por ciudad y precio máximo, publicación/edición/eliminación restringida por rol (`LANDLORD` y `ADMIN`) y propiedad del recurso (`ownerId`), persistida en PostgreSQL.
- **API Gateway / Reverse Proxy (`nginx-gateway`):** punto único de entrada HTTP en el puerto `80` que sirve la SPA React y enruta `/api/v1/auth/` y `/api/v1/properties*` hacia los microservicios internos.
- **Clientes Multiplataforma:** SPA Web (`frontend/`), Desktop portable Windows (`clients/desktop/` con configuración dinámica de IP) y Mobile Android (`clients/mobile/` con Capacitor 6 y configuración dinámica de IP).
- **CI/CD con 4 Quality Gates y Entrega Zero-SSH:** pipeline automatizado en GitHub Actions hacia Amazon ECR y despliegue remoto en EC2 mediante AWS Systems Manager (SSM).

---

## 2. Descomposición en Subsistemas

```mermaid
flowchart TB
    subgraph Clients["1. Clientes Multiplataforma"]
        WEB["Web SPA (React + TypeScript + Tailwind)<br/>frontend/"]
        DESK["Desktop Windows (Electron Portable)<br/>clients/desktop/"]
        MOB["Mobile Android (Capacitor 6 APK)<br/>clients/mobile/"]
    end

    subgraph Edge["2. API Gateway & Reverse Proxy"]
        NGINX["nginx-gateway (:80)<br/>frontend/nginx.conf"]
    end

    subgraph Core["3. Microservicios Core (Java 21 / Spring Boot 3)"]
        MS03["ms-03-identity-auth (:8083)<br/>JWT + BCrypt + RBAC + Policy"]
        MS04["ms-04-property-catalog (:8084)<br/>Catalogo + RBAC + Ownership"]
    end

    subgraph Data["4. Persistencia, Cache y Automatizacion"]
        PG[("PostgreSQL 16 (:5432)<br/>Tablas: users, properties")]
        REDIS[("Redis 7 (:6379)<br/>Sesiones + Blacklist JWT")]
        N8N["n8n (:5678)<br/>infrastructure/n8n/login-alert-workflow.json"]
    end

    subgraph Lake["5. Extension Data Lake & IA (Roadmap)"]
        S3[("Amazon S3 Data Lake<br/>Raw / Silver / Gold Parquet")]
        IOT["ms-01-iot-ingestion &<br/>ms-08-datalake-etl"]
        AI["ms-06-ai-orchestrator<br/>(Amazon Bedrock)"]
    end

    WEB --> NGINX
    DESK --> NGINX
    MOB --> NGINX

    NGINX -->|"/api/v1/auth/*"| MS03
    NGINX -->|"/api/v1/properties*"| MS04
    MS03 --> PG
    MS03 --> REDIS
    MS03 -.->|"Webhook @Async"| N8N
    MS04 --> PG

    IOT -.-> S3
    S3 -.-> AI
```

| Subsistema | Ubicación en el monorepo | Responsabilidad principal |
|---|---|---|
| **API Gateway / Reverse Proxy** | `frontend/nginx.conf`, `frontend/Dockerfile` | Enruta `/api/v1/auth/` a `ms-03-identity-auth:8083`, `/api/v1/properties` y `/api/v1/properties/` a `ms-04-property-catalog:8084` preservando `Authorization`, y sirve la SPA con `try_files $uri $uri/ /index.html;` + `gzip`. |
| **Identidad y Autenticación** | `services/ms-03-identity-auth/` | Registro, login, política de contraseñas (`PasswordPolicy`), firma/validación JWT HS256, revocación en Redis y disparo asíncrono hacia n8n. |
| **Catálogo de Propiedades** | `services/ms-04-property-catalog/` | CRUD de propiedades con filtros por `city` y `maxPrice`, validación JWT stateless y control RBAC + `ownerId`. |
| **Clientes Multiplataforma** | `frontend/`, `clients/desktop/`, `clients/mobile/` | Experiencias Web (React + Vite), Windows Portable (`.exe` Electron sin IP quemada) y Android (`.apk` Capacitor sin IP fija). |
| **Automatización de Eventos** | `infrastructure/n8n/login-alert-workflow.json` | Recibe webhook `POST /webhook/login-alert` desde `ms-03` y despacha correo SMTP de alerta de inicio de sesión. |
| **Data Lake & Microservicios Futuros** | `services/ms-01-*`, `ms-02-*`, `ms-05-*`..`ms-10-*` | Ingesta IoT (`ms-01`), ETL hacia Parquet en S3 (`ms-08`), analítica (`ms-02`), facturación (`ms-05`) e IA con Amazon Bedrock (`ms-06`). |

---

## 3. Estructura del Monorepo y Orquestación con Turborepo

El repositorio adopta un enfoque de **monorepo políglota**:
- **Capa JavaScript/TypeScript** gestionada mediante **npm workspaces** + **Turborepo v2** (`package.json` raíz y `turbo.json`).
- **Capa Backend Java** gestionada por módulos **Maven** independientes en `services/ms-*`, permitiendo builds aislados por microservicio y Dockerfiles multi-stage rápidos.

### Workspaces registrados en `package.json` raíz

| Workspace | Nombre de paquete | Scripts propios | Artefactos cacheados (`turbo.json`) |
|---|---|---|---|
| `frontend` | `roomiesmart-frontend` | `dev`, `build`, `preview` | `dist/**` |
| `clients/desktop` | `roomiesmart-desktop` | `start`, `build` | `dist-electron/**` |
| `clients/mobile` | `roomiesmart-mobile` | `sync` | Sin caché (`cache: false`) |
| `tests/functional` | `roomiesmart-functional-tests` | `test` | Sin caché (`cache: false`, `passThroughEnv: BASE_URL, CI`) |
| `tests/e2e` | `roomiesmart-e2e-tests` | `test`, `typecheck` | Sin caché en `test`; cacheable en `typecheck` |

### Tareas raíz disponibles vía Turborepo
- `npm run build` → `turbo run build` (construye todos los workspaces con script `build`).
- `npm run build:web` → `turbo run build --filter=roomiesmart-frontend`.
- `npm run build:desktop` → `turbo run build --filter=roomiesmart-desktop`.
- `npm run dev:web` → `turbo run dev --filter=roomiesmart-frontend` (`persistent: true`, `cache: false`).
- `npm run lint` / `npm run typecheck` → omite sin error los workspaces que no definen esos scripts.
- `npm run test:functional` / `npm run test:e2e` → ejecuta las suites QA filtradas por paquete.

---

## 4. Mapeo de Infraestructura en AWS y Separación QA vs. Producción

Toda la infraestructura base está definida como código en **`infrastructure/terraform/`**:

| Recurso AWS | Archivo Terraform | Configuración exacta |
|---|---|---|
| **Amazon EC2** | `infrastructure/terraform/main.tf` | `aws_instance.roomiesmart_server`, AMI oficial Ubuntu 24.04 LTS (`owners = ["099720109477"]`), `t3.small`, disco raíz `gp3` de `20 GB` cifrado, `IMDSv2` obligatorio (`http_tokens = "required"`), `iam_instance_profile = var.iam_instance_profile` (`LabInstanceProfile`). |
| **Bootstrap EC2** | `infrastructure/terraform/user_data.sh` | Crea `2 GB` de swap (`/swapfile`), instala `git`, `curl`, `unzip`, **AWS CLI v2**, **Docker Engine**, **Docker Compose v2** y habilita `amazon-ssm-agent`. |
| **Security Group** | `infrastructure/terraform/main.tf` | `aws_security_group.roomiesmart_sg`: puertos entrantes `22` (`var.allowed_ssh_cidr`), `80` (`0.0.0.0/0`), `443` (`0.0.0.0/0`); tráfico saliente abierto. |
| **Amazon ECR** | `infrastructure/terraform/ecr.tf` | 3 repositorios (`roomiesmart/ms-03-identity-auth`, `roomiesmart/ms-04-property-catalog`, `roomiesmart/nginx-gateway`), `scan_on_push = true`, `force_delete = true`, `aws_ecr_lifecycle_policy` reteniendo solo las últimas **5 imágenes**. |
| **AWS SSM (Zero-SSH)** | `.github/workflows/ci-cd-prod.yml` | Ejecución remota sin abrir SSH mediante `aws ssm send-command` (`AWS-RunShellScript`) validando `Status == "Success"`. |
| **Amazon S3 Data Lake** | Roadmap (`ms-01`, `ms-08`) | Almacenamiento desacoplado de objetos inmutables (*Raw/Bronze* JSON y *Silver/Gold* Parquet) y activos estáticos. |

### Separación lógica y efímera: QA vs. Producción
- **Validación en PR (`qa`, `prod`, `main`):** GitHub Actions levanta un stack efímero aislado por cada Quality Gate (`docker-compose.prod.yml` + `.env.ci` generado al vuelo), ejecuta las pruebas y destruye contenedores y volúmenes (`down -v`) con `if: always()`. La fase de CD permanece bloqueada en eventos `pull_request`.
- **Entrega a `qa` vs. `prod`/`main`:** Al aprobar el merge (`push` a `qa`, `prod` o `main`), el pipeline etiqueta las imágenes en ECR con `${{ github.sha }}`, `${ENV_TAG}` (`qa` en rama `qa`, `prod` en `prod`/`main`, `manual` en `workflow_dispatch`) y `latest`, permitiendo trazabilidad exacta por entorno y despliegue determinístico del commit (`IMAGE_TAG=${{ github.sha }}`).

---

## 5. Estrategia de Despliegue e Imágenes Docker

### Construcción y publicación de imágenes (`.github/workflows/ci-cd-prod.yml`)
1. Cada microservicio y el gateway usan **Dockerfiles multi-stage**:
   - `services/ms-03-identity-auth/Dockerfile`: `maven:3.9.9-eclipse-temurin-21-alpine` → `eclipse-temurin:21-jre-alpine` (usuario no-root `spring`, puerto `8083`).
   - `services/ms-04-property-catalog/Dockerfile`: `maven:3.9.9-eclipse-temurin-21-alpine` → `eclipse-temurin:21-jre-alpine` (usuario no-root `spring`, puerto `8084`).
   - `frontend/Dockerfile`: `node:22-alpine` (`npm ci && npm run build`) → `nginx:alpine` (puerto `80`).
2. El job `build-and-push-ecr` autentica vía `aws-actions/amazon-ecr-login@v2` y publica las 3 imágenes únicamente si los **4 Quality Gates** pasan en verde.

### Descarga y orquestación en EC2 (`docker-compose.ecr.yml`)
- A diferencia de `docker-compose.prod.yml` (que usa `build:` para CI efímero o compilación local), **`docker-compose.ecr.yml`** consume exclusivamente imágenes inmutables preconstruidas:
  - `${ECR_REGISTRY}/roomiesmart/ms-03-identity-auth:${IMAGE_TAG:-latest}`
  - `${ECR_REGISTRY}/roomiesmart/ms-04-property-catalog:${IMAGE_TAG:-latest}`
  - `${ECR_REGISTRY}/roomiesmart/nginx-gateway:${IMAGE_TAG:-latest}`
- Mantiene en la red privada `roomiesmart-net` los servicios de soporte `redis:7-alpine`, `postgres:16-alpine` (volumen `postgres_data`) y `n8nio/n8n:latest` (volumen `n8n_data`, `NODE_OPTIONS=--max-old-space-size=384`).
- El job `deploy-prod-ssm` actualiza `ECR_REGISTRY` e `IMAGE_TAG` en `.env.prod` dentro de la EC2 y ejecuta `docker compose -f docker-compose.ecr.yml --env-file .env.prod pull` seguido de `up -d --remove-orphans`.

---

## 6. Estrategia de Pruebas Automatizadas (4 Quality Gates) y Gobernanza

| Quality Gate | Job en `ci-cd-prod.yml` | Herramienta y ruta | Alcance y criterio de bloqueo |
|---|---|---|---|
| **Gate 1 — Unit Tests** | `Quality Gate 1 - Unit Tests` | JUnit 5 + Mockito + MockMvc (`services/ms-03-identity-auth`, `services/ms-04-property-catalog`) | 34 tests en MS-03 (política de contraseñas, AuthService, JPA, n8n, CORS) y 31 tests en MS-04 (PropertyService, JPA, JWT, RBAC). Debe pasar 100%. |
| **Gate 2 — Functional Tests** | `Quality Gate 2 - Functional Tests` | Node `node:test` + `fetch` (`tests/functional/api.functional.test.mjs`) | Verifica gateway, healthchecks, registro/login/validación `LANDLORD`, CRUD de propiedades, registro/login `TENANT`, bloqueo RBAC `403` y rechazo `401`. |
| **Gate 3 — E2E Tests** | `Quality Gate 3 - E2E Tests (Playwright)` | Playwright Chromium headless (`tests/e2e/tests/roomiesmart.spec.ts`) | Verifica carga sin errores de consola, registro/login/publicación de `LANDLORD` en UI y ocultamiento de acciones de gestión para `TENANT`. Sube reporte y screenshots ante fallo. |
| **Gate 4 — Load Tests** | `Quality Gate 4 - Load Tests (k6)` | Grafana k6 (`tests/load/load-test.js`) | Rampa `5 -> 15 -> 0` VUs (40 s) con `setup()` de datos reales. Umbrales obligatorios: **`http_req_failed < 1%`** (`rate<0.01`) y **`p(95) < 1500 ms`**. Exporta `summary.json`. |

### Gobernanza GitFlow + Rulesets
- **Flujo de ramas:** `feature/*` / `fix/*` → `dev` → `qa` → `prod` / `main`.
- **Workflows especializados:** `ci-ms-03.yml`, `ci-ms-04.yml` y `ci-terraform.yml` validan cambios focalizados desde `dev`; **`ci-cd-prod.yml`** actúa como compuerta obligatoria en PR hacia `qa`, `prod` y `main`.
- **Branch Protection / Rulesets en `prod`:** exige PR revisado y aprobación obligatoria de los 4 status checks (`Quality Gate 1` a `Quality Gate 4`) antes de habilitar el merge y la entrega a ECR/EC2.

---

## 7. Decisiones Arquitectónicas Clave (ADR Resumidos)

### ADR-01: Arquitectura Hexagonal estricta en microservicios Java
- **Decisión:** Mantener `domain` y `application` 100% libres de Spring, JPA, Redis, JJWT y Resilience4j.
- **Justificación:** Permite pruebas unitarias rápidas en milisegundos sin levantar PostgreSQL ni Redis, y habilitó sustituir `InMemoryUserRepositoryAdapter` por `JpaUserRepositoryAdapter` e incorporar `N8nLoginNotificationAdapter` sin tocar las reglas de negocio.

### ADR-02: Amazon S3 para Data Lake / estáticos vs. Amazon EC2 para cómputo
- **Decisión:** Utilizar **EC2** (con Docker Compose) para cargas de cómputo transaccional y **Amazon S3** para el Data Lake analítico en formato columnar **Parquet** y archivos estáticos.
- **Justificación:** S3 desacopla almacenamiento de cómputo con durabilidad de 11 nueves, costo marginal por GB y lectura directa por motores analíticos (Athena/Glue/Spark), mientras EC2 se optimiza únicamente para latencia de microservicios y el gateway.

### ADR-03: Amazon Bedrock para `ms-06-ai-orchestrator` frente a otros servicios de IA
- **Decisión:** Seleccionar **Amazon Bedrock** como motor de IA generativa para `ms-06-ai-orchestrator`.
- **Justificación:** Es completamente *serverless* (sin aprovisionar ni pagar instancias GPU 24/7 como SageMaker Endpoints), opera con autenticación IAM nativa dentro del perímetro de AWS (los prompts y datos de usuarios no se usan para reentrenar modelos base) y ofrece acceso unificado a múltiples modelos fundacionales (Claude, Titan, Llama) bajo una sola API.

### ADR-04: Hoja de ruta de evolución Enterprise
Para escalar desde el entorno académico en una EC2 única hacia alta disponibilidad multi-AZ:
1. **Orquestación sin servidor:** migrar contenedores de EC2 + Docker Compose hacia **Amazon ECS Fargate** con autoescalado por CPU/RPS y **Amazon RDS (PostgreSQL)** + **ElastiCache (Redis)**.
2. **Borde, TLS y Balanceo:** incorporar **Cloudflare (HTTPS 443 + WAF + DDoS)** delante de **Amazon API Gateway** y **ALB/NLB** para terminación TLS, rate limiting y enrutamiento por prefijo.
3. **Identidad Corporativa (IAM Federado):** evolucionar `ms-03` integrando **Keycloak** federado con **LDAP / Active Directory** (OIDC + JWKS), reemplazando la clave simétrica HS256 compartida por llaves asimétricas RS256 rotables sin acoplar `ms-04` gracias a `TokenValidatorPort`.
4. **Observabilidad distribuida:** instrumentar trazas, métricas y logs correlacionados con **OpenTelemetry** exportando hacia CloudWatch / Jaeger / Prometheus.
5. **Resiliencia y consistencia distribuida:** extender los patrones **Retry** y **Circuit Breaker** (ya activos con Resilience4j en `ms-03` y `ms-04`) con **Bulkhead**, colas SQS/EventBridge y el patrón **Saga** (orquestada o coreografiada) para flujos transaccionales entre `ms-04` (reservas), `ms-05` (facturación) y `ms-07` (notificaciones).
