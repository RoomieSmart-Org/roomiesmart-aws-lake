# System Design Document (SDD) — RoomieSmart AWS Lake

- **Proyecto:** RoomieSmart AWS Lake (`roomiesmart-aws-lake`)
- **Arquitectura:** 4 Microservicios operativos con Arquitectura Hexagonal estricta + Monorepo con Turborepo + Saga Coreografiada + Observabilidad OTel/Jaeger + Identidad Corporativa Keycloak/OpenLDAP
- **Plataforma Cloud:** Amazon Web Services (ALB, Bastion Host, EC2 `t3.medium`, 5 repositorios ECR por entorno, SSM Zero-SSH, API Gateway v2, S3 Data Lake + tfstate remoto, Terraform) + Cloudflare (HTTPS 443)
- **Documentos relacionados:** [ODD.md](./ODD.md) | [docs/architecture/README.md](./architecture/README.md)

---

## 1. Propósito y Alcance Operativo

**RoomieSmart** es una plataforma cloud-native para la gestión inteligente de vivienda compartida, facturación distribuida y telemetría IoT de medidores, accesible desde clientes Web, Desktop (Windows portable) y Mobile (Android APK).

### Microservicios y capacidades operativas implementadas
1. **`ms-03-identity-auth` (`:8083`):** registro con política estricta de contraseñas (`PasswordPolicy`), login con BCrypt, emisión/validación JWT HS256, revocación en Redis, persistencia en PostgreSQL y alertas asíncronas de login vía n8n.
2. **`ms-04-property-catalog` (`:8084`):** catálogo de propiedades con filtros `city`/`maxPrice`, validación JWT stateless y control RBAC (`LANDLORD`/`ADMIN` en escritura + verificación de `ownerId`).
3. **`ms-05-billing` (`:8085`):** facturación ACID con **GraphQL** (`/graphql`) y **REST** (`/api/v1/billing/invoices`), validación HTTP hacia `ms-04` protegida con **Resilience4j** (`@Retry`, `@CircuitBreaker`, `@TimeLimiter` + fallback) y **Saga Coreografiada** sobre RabbitMQ (`PENDING -> CONFIRMED` / compensación `COMPENSATED`).
4. **`ms-01-iot-ingestion` (`:8081`):** ingesta de telemetría de medidores inteligentes vía **MQTT** (Eclipse Paho v3 sobre RabbitMQ `:1883`) y **REST** (`/api/v1/iot/*`), clasificación de umbrales (`NORMAL`/`WARNING`/`CRITICAL`) y participante Saga validando o rechazando facturas.
5. **Seguridad Transversal:** **Keycloak 25** (`/auth`, realm `roomiesmart`, cliente OIDC `roomiesmart-web`) federado contra **OpenLDAP 1.5** (`dc=roomiesmart,dc=local`, OUs `users`/`groups`, equivalente corporativo a Active Directory).
6. **Observabilidad Distribuida:** **OpenTelemetry Java Agent v2.10.0** inyectado en los 4 Dockerfiles exportando trazas OTLP HTTP (`:4318`) hacia **Jaeger 1.60** (`:16686`).

---

## 2. Arquitectura Global del Sistema

```mermaid
flowchart TB
    subgraph Edge["Borde, TLS y Balanceo L7"]
        CLIENTS["Clientes: Web SPA / Desktop Electron / Mobile APK"]
        CF["Cloudflare Proxy (HTTPS 443 + WAF + DDoS)<br/>o Cloudflare Tunnel opcional"]
        ALB["AWS Application Load Balancer (:80)<br/>alb_bastion.tf"]
        NGINX["nginx-gateway (:80)<br/>frontend/nginx.conf (Upstreams L7)"]
    end

    subgraph Core["4 Microservicios Java 21 (Hexagonal + OTel Agent v2.10.0)"]
        MS03["ms-03-identity-auth (:8083)<br/>JWT + BCrypt + Redis + n8n"]
        MS04["ms-04-property-catalog (:8084)<br/>Catalogo + RBAC + Ownership"]
        MS05["ms-05-billing (:8085)<br/>GraphQL + Resilience4j + Saga"]
        MS01["ms-01-iot-ingestion (:8081)<br/>MQTT Paho + REST + Saga"]
    end

    subgraph Platform["Mensajeria, Datos, Seguridad y Observabilidad"]
        PG[("PostgreSQL 16 (:5432)<br/>users, properties, invoices, meter_readings")]
        REDIS[("Redis 7 (:6379)<br/>Sesiones + Blacklist JWT")]
        RMQ["RabbitMQ 3.13 (:5672 AMQP / :1883 MQTT)<br/>roomiesmart.saga.exchange + DLX"]
        KC["Keycloak 25 (:8080/auth)<br/>Realm roomiesmart (OIDC)"]
        LDAP["OpenLDAP 1.5 (:389)<br/>dc=roomiesmart,dc=local"]
        JAEGER["Jaeger 1.60 (:4318 OTLP / :16686 UI)"]
        N8N["n8n (:5678)<br/>login-alert-workflow.json"]
    end

    CLIENTS -->|"HTTPS 443"| CF --> ALB --> NGINX
    NGINX -->|"/api/v1/auth/*"| MS03
    NGINX -->|"/api/v1/properties*"| MS04
    NGINX -->|"/graphql & /api/v1/billing/*"| MS05
    NGINX -->|"/api/v1/iot/*"| MS01
    NGINX -->|"/auth/*"| KC

    KC -->|"LDAP Federation"| LDAP
    MS03 --> PG
    MS03 --> REDIS
    MS03 -.->|"Webhook @Async"| N8N
    MS04 --> PG
    MS05 -->|"HTTP + Retry/CB"| MS04
    MS05 --> PG
    MS05 <-->|"AMQP Saga"| RMQ
    MS01 <-->|"AMQP Saga + MQTT :1883"| RMQ
    MS01 --> PG

    MS03 -.->|"OTLP"| JAEGER
    MS04 -.->|"OTLP"| JAEGER
    MS05 -.->|"OTLP"| JAEGER
    MS01 -.->|"OTLP"| JAEGER
```

---

## 3. Monorepo con Turborepo y Conexión con Amazon ECR

### 3.1 Orquestación de Workspaces (`package.json` raíz + `turbo.json`)
- **Workspaces Node/JS:** `frontend` (`roomiesmart-frontend`), `clients/desktop` (`roomiesmart-desktop`), `clients/mobile` (`roomiesmart-mobile`), `tests/functional` (`roomiesmart-functional-tests`) y `tests/e2e` (`roomiesmart-e2e-tests`).
- **Microservicios Java:** módulos Maven independientes en `services/ms-01-*`, `ms-03-*`, `ms-04-*` y `ms-05-*` para builds paralelos y Dockerfiles multi-stage desacoplados.
- **Validación en CI:** el target `monorepo-docs` en `.github/workflows/ci-pr-quality-gates.yml` ejecuta `npx turbo run build --dry-run` y `npx turbo run lint --dry-run`.

### 3.2 Integración con Amazon ECR (`.github/workflows/cd-deploy.yml` y `docker-compose.ecr.yml`)
1. **Repositorios por ambiente (`infrastructure/terraform/ecr.tf`):** crea 5 repositorios por ambiente (`roomiesmart-qa/<servicio>` y `roomiesmart-prod/<servicio>`) para `ms-01-iot-ingestion`, `ms-03-identity-auth`, `ms-04-property-catalog`, `ms-05-billing` y `nginx-gateway`, con `scan_on_push = true` y retención de 5 imágenes en QA / 15 en Prod.
2. **Construcción y publicación (`.github/workflows/cd-deploy.yml`):** tras merge a `qa` o `prod`, calcula `DEPLOY_ENV` y `IMAGE_TAG="${DEPLOY_ENV}-${GITHUB_SHA::7}"`, autentica con `aws-actions/amazon-ecr-login@v2`, construye y sube las 5 imágenes con tags `:${DEPLOY_ENV}-${SHORT_SHA}` y `:${DEPLOY_ENV}-latest` (sin mezclar QA y Prod).
3. **Despliegue Zero-SSH (`docker-compose.ecr.yml` + AWS SSM):** el mismo workflow envía `aws ssm send-command` hacia `EC2_INSTANCE_ID_QA` (en `qa`, sin fallback a Prod) o `EC2_INSTANCE_ID_PROD` (en `prod`), actualiza `DEPLOY_ENV`, `ECR_REGISTRY` e `IMAGE_TAG` en `.env.prod` y ejecuta `docker compose -f docker-compose.ecr.yml --env-file .env.prod pull && up -d --remove-orphans`.

---

## 4. Seguridad, Mensajería, Observabilidad y Resiliencia

| Pilar | Tecnología y archivos reales | Comportamiento verificado |
|---|---|---|
| **Identidad Federada** | `infrastructure/identity/openldap/bootstrap.ldif` + `infrastructure/identity/keycloak/realm-export.json` | OpenLDAP provisiona `dc=roomiesmart,dc=local` (`ou=users`, `ou=groups`, `ADMIN`/`LANDLORD`/`TENANT`); Keycloak importa el realm `roomiesmart`, cliente OIDC `roomiesmart-web` y proveedor LDAP `ldap://openldap:389`. Nginx expone `/auth/` preservando `X-Forwarded-Proto`. |
| **Observabilidad** | `services/*/Dockerfile` + `jaegertracing/all-in-one:1.60` | Los 4 Dockerfiles instalan `opentelemetry-javaagent.jar` v2.10.0 (`OTEL_SDK_DISABLED=true` por defecto, activado con `OTEL_SDK_DISABLED=false` y `OTEL_EXPORTER_OTLP_ENDPOINT=http://jaeger:4318` en Compose). |
| **Saga + Retry/CB** | `ms-05-billing` + `ms-01-iot-ingestion` + `infrastructure/rabbitmq/enabled_plugins` | RabbitMQ habilita `rabbitmq_management` y `rabbitmq_mqtt`. `ms-05` valida propiedades en `ms-04` con Resilience4j (`@Retry`, `@CircuitBreaker`, `@TimeLimiter`), persiste factura `PENDING` y emite `billing.invoice.created`; `ms-01` responde `iot.meter.confirmed` (`CONFIRMED`) o `iot.meter.rejected` (`COMPENSATED` + `compensationReason`). |
| **Protocolos Multi-estilo** | REST + **GraphQL** (`/graphql`) + **MQTT** (`tcp://rabbitmq:1883`) + **AMQP** (`:5672`) | `ms-05` expone Queries/Mutations GraphQL (`schema.graphqls`) y REST; `ms-01` consume `roomiesmart/meters/+/reading` con Eclipse Paho v3 y reconexión no bloqueante. |

---

## 5. Infraestructura AWS, Bastion Host y Decisiones Cloud (ADRs)

### 5.1 Estado remoto Terraform y separación QA vs. Prod
- **Backend remoto (`infrastructure/terraform/backend.tf` + `bootstrap-state.sh`):** almacena el estado cifrado y versionado en `s3://roomiesmart-tfstate-<ACCOUNT_ID>` con claves separadas `roomiesmart/qa/terraform.tfstate` y `roomiesmart/prod/terraform.tfstate`.
- **Diferencias QA vs. Prod (`qa.tfvars` vs. `prod.tfvars`):** ambos usan `instance_type = "t3.medium"` (4 GB RAM, suficiente para los 4 MS con `-Xmx192m` + Keycloak/OpenLDAP/RabbitMQ/Jaeger) y `bastion_instance_type = "t3.micro"`, diferenciando nombres/tags (`qa` vs `prod`), retención ECR (`5` vs `15`), throttling API Gateway (`50/25` vs `200/100`) y `force_destroy` del bucket Data Lake (`true` en QA, `false` en Prod).

### 5.2 Balanceo (ALB vs. NLB vs. GWLB) + Cloudflare 443
- **Decisión:** usar **Application Load Balancer (ALB, Capa 7)** en `infrastructure/terraform/alb_bastion.tf` (Target Group HTTP `:80`, healthcheck `/`, SG `80/443`) detrás de **Cloudflare Proxy en puerto 443** (o **Cloudflare Tunnel** opcional mediante `profiles: ["cloudflare"]` en `docker-compose.ecr.yml`).
- **Comparativa técnica:**
  - **ALB (elegido):** opera en L7 (HTTP/HTTPS), entiende headers `X-Forwarded-For`/`X-Forwarded-Proto`, permite enrutamiento por path (`/graphql`, `/api/v1/*`, `/auth/`), healthchecks HTTP y se integra de forma directa con Cloudflare (CNAME hacia `alb_dns_name`) y AWS WAF.
  - **NLB (descartado para borde HTTP):** opera en L4 (TCP/TLS) para latencia ultra-baja o tráfico no-HTTP (p. ej. si se expusiera MQTT `:1883` externamente), pero carece de enrutamiento por rutas HTTP y encabezados L7.
  - **GWLB (descartado):** orientado a inspección transparente de paquetes mediante appliances virtuales de red (firewalls L3/GENEVE), innecesario para una aplicación web/API.

### 5.3 Bastion Host y Guía Reproducible de Prueba
- **Diseño (`infrastructure/terraform/alb_bastion.tf` y `main.tf`):** `aws_instance.bastion` (`t3.micro` en subred pública con `bastion_sg` restringido a puerto `22`). El Security Group de la instancia de aplicación (`roomiesmart_sg`) **bloquea SSH directo desde Internet** y acepta puerto `22` **únicamente desde `aws_security_group.bastion_sg.id`**.
- **Prueba reproducible (`scripts/test-bastion.sh`):**
  ```bash
  ./scripts/test-bastion.sh ./roomiesmart-ec2-key.pem <BASTION_PUBLIC_IP> <APP_PRIVATE_IP> <APP_PUBLIC_IP>
  ```
  Verifica: (1) `nc -zv` al puerto 22 del Bastion, (2) bloqueo de SSH directo a la EC2 de aplicación, (3) salto `ssh -J ubuntu@<BASTION> ubuntu@<APP_PRIVATE_IP>` listando contenedores Docker y (4) port-forwarding `ssh -L 16687:<APP_PRIVATE_IP>:16686` hacia Jaeger UI.

### 5.4 Decisiones Cloud Clave
- **Amazon S3 vs. Amazon EC2:** **EC2** ejecuta cómputo transaccional con estado en red privada (`roomiesmart-net`); **S3** (`roomiesmart-datalake-<env>-<account_id>` y `roomiesmart-tfstate-<account_id>`) provee almacenamiento de objetos desacoplado, versionado y cifrado AES256 para el Data Lake Parquet y el estado remoto de Terraform sin ocupar disco de la instancia.
- **Amazon ECS Fargate vs. Amazon EC2:** En AWS Academy Learner Lab se ejecuta sobre **EC2 `t3.medium` + Docker Compose + ALB + SSM** por compatibilidad con `LabInstanceProfile` (sin permisos para crear roles IAM de ejecución de tareas ECS) y control de costos; la migración a **ECS Fargate** en una cuenta enterprise reutiliza exactamente las mismas 5 imágenes inmutables de Amazon ECR, los mismos healthchecks `/actuator/health` y el mismo ALB Target Group.
- **Amazon Bedrock (`ms-06-ai-orchestrator`):** elegido frente a SageMaker Endpoints por ser *serverless* (pago por token, sin GPUs 24/7), autenticar con IAM dentro del perímetro AWS sin reentrenar modelos base con datos de clientes y ofrecer acceso multi-modelo bajo una sola API.

---

## 6. CI/CD Selectivo (0 Skipped) y Flujo de Releases SemVer

- **PR Quality Gates (`.github/workflows/ci-pr-quality-gates.yml`):** matriz dinámica basada en `dorny/paths-filter@v3` con **0 jobs `Skipped`** (`ms-03-unit`, `ms-04-unit`, `ms-05-unit`, `ms-01-unit`, `frontend-build`, `desktop-client`, `mobile-client`, `monorepo-docs`, `infra-terraform`, `ci-compose`, `integration-e2e-load`) consolidados en el check obligatorio **`3. PR Quality Gate Summary`**.
- **GitOps Terraform (`.github/workflows/gitops-terraform.yml`):** validación estática en PR (`fmt`, `init -backend=false`, `validate`) y `plan`/`apply` con backend remoto S3 en `qa`/`prod`.
- **Releases con Semantic Versioning (`.github/workflows/release-semver.yml`):** al etiquetar o despachar una versión SemVer (`v1.1.0` para nuevas funcionalidades retrocompatibles, `v1.1.1` para correcciones *patch*), valida el formato `vX.Y.Z`, re-etiqueta las imágenes inmutables de `roomiesmart-prod/*` en Amazon ECR con el tag de versión vía AWS CLI y publica el GitHub Release con notas de cambio automáticas.
