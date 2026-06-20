# CareerPath AI Backend

Backend de `CareerPath AI`, proyecto para `HACK//UTEC`. Este servicio permite:

- registrar usuarios con rol `STUDENT` y `COMPANY`
- crear ofertas laborales y revisiones privadas
- crear postulaciones con CV en texto o PDF
- procesar el análisis de compatibilidad de forma asíncrona
- exponer resultados privados al estudiante
- exponer ranking privado solo a la empresa

## Arquitectura

Diagrama visual:

![Arquitectura CareerPath AI](./docs/architecture.svg)

Flujo principal:

`Frontend -> Backend API -> Object Storage -> OCI Queue -> OCI Function/Worker -> Groq API -> Oracle Database -> Backend API -> Frontend`

Responsabilidades:

- `Backend API`: autenticación, validación, autorización, carga de archivos, creación de ofertas y postulaciones.
- `Object Storage`: almacenamiento del CV y PDF de la oferta.
- `OCI Queue`: desacopla la creación de la postulación del análisis IA.
- `OCI Function/Worker`: consume eventos, ejecuta el análisis y persiste resultados.
- `Groq API`: calcula compatibilidad, fortalezas, brechas y ruta de aprendizaje.
- `Oracle Database`: persistencia relacional y auditoría de procesamiento.

## Procesamiento por lotes y resiliencia

El worker procesa eventos en lotes y evita pérdida de datos:

- `BATCH_SIZE = 25` en [processApplication.function.ts](C:/Users/Darlene/Downloads/HACKATON_CLOUD/hackcloud/backend/src/functions/processApplication.function.ts:1)
- retry automático con `WORKER_MAX_RETRIES`
- requeue diferido con `WORKER_RETRY_DELAY_SECONDS`
- backoff exponencial de Groq con `GROQ_INITIAL_BACKOFF_MS`
- fallback a `FAILED` si se agotan los intentos
- `RAW_RESPONSE` del LLM guardado para auditoría

## Validación del payload LLM

La respuesta JSON de Groq se valida con `Zod` antes de persistirse:

- `compatibilityScore`: número entre `0` y `100`
- `strengths`: `string[]`
- `missingSkills`: array con `skill`, `importance`, `reason`
- `learningPath`: array con `step`, `title`, `description`, `estimatedTime`, `resources`
- `studentRecommendation`: `string`
- `companySummary`: `string`

Si la validación falla, se lanza error y entra al mecanismo existente de retry automático.

## Requisitos previos

- `Node.js 20+`
- `npm`
- `Docker`
- una cuenta en `Groq Cloud`

## Entregable limpio

### `.gitignore`

El proyecto ya excluye correctamente:

- `node_modules/`
- `dist/`
- `.env`
- `uploads/`

Archivo relevante:

- [.gitignore](C:/Users/Darlene/Downloads/HACKATON_CLOUD/hackcloud/backend/.gitignore:1)

### Generar zip limpio

Desde [backend](C:/Users/Darlene/Downloads/HACKATON_CLOUD/hackcloud/backend):

```bash
zip -r ../careerpath-ai-backend-clean.zip . \
  -x "node_modules/*" "dist/*" ".env" ".env.*" "uploads/*" ".git/*" ".DS_Store"
```

Si quieres conservar `.env.example`, esta exclusión ya lo permite porque el archivo se llama distinto de `.env`.

## Instalación

```bash
cd backend
npm install
cp .env.example .env
```

## Variables de entorno

Configuración mínima:

```env
PORT=3000
NODE_ENV=development
JWT_SECRET=super-secret-change-me
JWT_EXPIRES_IN=7d

DB_USER=system
DB_PASSWORD=oracle
DB_CONNECTION_STRING=localhost/FREEPDB1
DB_POOL_MIN=1
DB_POOL_MAX=10
DB_POOL_INCREMENT=1

LOCAL_UPLOAD_DIR=uploads
STORAGE_DRIVER=local

QUEUE_DRIVER=local

GROQ_API_KEY=tu_api_key_real
GROQ_MODEL=llama-3.3-70b-versatile
GROQ_API_URL=https://api.groq.com/openai/v1/chat/completions
GROQ_MAX_RETRIES=3
GROQ_INITIAL_BACKOFF_MS=1000

WORKER_MAX_RETRIES=3
WORKER_RETRY_DELAY_SECONDS=30
FUNCTION_POLL_INTERVAL_MS=3000
EMBEDDED_WORKER_ENABLED=true
CORS_ORIGIN=*
```

## Oracle local

Puedes usar `docker compose` o `docker run`.

### Opción `docker compose`

```bash
docker compose up -d oracle
docker compose cp ./sql/schema.sql oracle:/tmp/schema.sql
docker compose exec oracle sqlplus system/oracle@localhost/FREEPDB1 @/tmp/schema.sql
```

### Opción `docker run`

```bash
docker run -d \
  --name oracle-free \
  -p 1521:1521 \
  -e ORACLE_PWD=oracle \
  container-registry.oracle.com/database/free:latest
```

Luego:

```bash
docker cp ./sql/schema.sql oracle-free:/tmp/schema.sql
docker exec -it oracle-free bash
sqlplus system/oracle@localhost/FREEPDB1
@/tmp/schema.sql
```

## Ejecución local

### API

```bash
npm run dev
```

### Worker local

Tienes dos modos válidos:

1. `Embedded worker`

- Usa `QUEUE_DRIVER=local`
- Usa `EMBEDDED_WORKER_ENABLED=true`
- Se activa automáticamente al levantar la API

2. Worker separado

```bash
npm run worker:dev
```

Resumen:

- `worker:dev` es el runner de desarrollo explícito
- `handler()` es el entrypoint serverless para OCI Functions en producción

## Healthcheck

```bash
curl http://localhost:3000/health
```

Respuesta esperada:

```json
{"ok":true,"service":"CareerPath AI backend"}
```

## Despliegue como OCI Function real

Archivos incluidos:

- [func.yaml](C:/Users/Darlene/Downloads/HACKATON_CLOUD/hackcloud/backend/func.yaml:1)
- [ociQueueHandler.ts](C:/Users/Darlene/Downloads/HACKATON_CLOUD/hackcloud/backend/src/functions/ociQueueHandler.ts:1)
- [processApplication.function.ts](C:/Users/Darlene/Downloads/HACKATON_CLOUD/hackcloud/backend/src/functions/processApplication.function.ts:1)

### Qué hace cada pieza

- `processApplication.function.ts`: contiene la lógica de negocio y exporta `handler()`
- `ociQueueHandler.ts`: envuelve `handler()` para el runtime de OCI Functions con `@fnproject/fdk`
- `func.yaml`: define runtime `node`, imágenes de build/run y entrypoint

### Build local previo

```bash
npm install
npm run build
```

### Deploy con `fn deploy`

Asumiendo que ya configuraste `fn` CLI, contexto OCI y application:

```bash
fn -v deploy --app <oci-functions-app-name>
```

### Variables para la Function

Configura las variables de entorno necesarias en OCI Functions:

- `DB_USER`
- `DB_PASSWORD`
- `DB_CONNECTION_STRING`
- `STORAGE_DRIVER=oci`
- `QUEUE_DRIVER=oci`
- `OCI_REGION`
- `OCI_TENANCY_ID`
- `OCI_USER_ID`
- `OCI_FINGERPRINT`
- `OCI_PRIVATE_KEY_PATH` o el mecanismo equivalente que uses en la imagen
- `OCI_OBJECT_STORAGE_NAMESPACE`
- `OCI_OBJECT_STORAGE_BUCKET`
- `OCI_QUEUE_ID`
- `OCI_QUEUE_ENDPOINT`
- `GROQ_API_KEY`
- `GROQ_MODEL`
- `GROQ_API_URL`
- `GROQ_MAX_RETRIES`
- `GROQ_INITIAL_BACKOFF_MS`
- `WORKER_MAX_RETRIES`
- `WORKER_RETRY_DELAY_SECONDS`

### Conectar OCI Queue como trigger

Flujo recomendado:

1. La API publica mensajes en `OCI Queue`
2. Configuras una suscripción/trigger desde `OCI Queue` hacia la Function
3. La Function se invoca y ejecuta `handler()`
4. La Function actualiza `APPLICATIONS`, `PROCESSING_EVENTS` y `AI_ANALYSIS_RESULTS`

La configuración exacta del trigger puede hacerse desde la consola OCI según la región y el servicio de eventos/cola habilitado, pero el contrato del backend ya queda listo:

- el producer envía `{ applicationId, eventId }`
- la lógica serverless reutiliza el mismo `handler()`

## Endpoints

### Auth

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name":"Alice Student",
    "email":"alice@example.com",
    "password":"secret123",
    "role":"STUDENT"
  }'
```

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email":"alice@example.com",
    "password":"secret123"
  }'
```

### Usuario actual

```bash
curl http://localhost:3000/api/users/me \
  -H "Authorization: Bearer TOKEN"
```

### Crear oferta laboral

```bash
curl -X POST http://localhost:3000/api/jobs/offers \
  -H "Authorization: Bearer COMPANY_TOKEN" \
  -F "title=Backend Engineer Intern" \
  -F "descriptionText=Buscamos estudiante con Node.js, SQL y APIs REST" \
  -F "status=OPEN"
```

### Crear postulación

Modo público:

```bash
curl -X POST http://localhost:3000/api/applications \
  -H "Authorization: Bearer STUDENT_TOKEN" \
  -F "offerId=1" \
  -F "cvText=Estudiante de ingeniería con experiencia en Node.js y SQL"
```

Modo privado:

```bash
curl -X POST http://localhost:3000/api/applications \
  -H "Authorization: Bearer STUDENT_TOKEN" \
  -F "opportunityTitle=Backend Engineer Intern" \
  -F "jobText=Buscamos estudiante con Node.js, Docker y APIs REST" \
  -F "cvText=Estudiante de ingeniería con experiencia en Node.js y SQL"
```

### Consultar resultado propio

```bash
curl http://localhost:3000/api/applications/1/result \
  -H "Authorization: Bearer STUDENT_TOKEN"
```

### Ver ranking privado

```bash
curl http://localhost:3000/api/company/offers/1/ranking \
  -H "Authorization: Bearer COMPANY_TOKEN"
```

## Privacidad

- Un estudiante solo puede ver sus propias postulaciones.
- Un estudiante puede ver ofertas públicas de empresa y sus propias oportunidades privadas.
- Un estudiante no puede ver rankings globales.
- Solo usuarios con rol `COMPANY` pueden acceder al ranking privado.
- El `companySummary` solo se expone en endpoints de empresa.

## Docker

Levantar API, worker y Oracle:

```bash
docker compose up --build
```

## Estructura

```text
backend/
├── docs/
│   └── architecture.svg
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── config/
│   ├── routes/
│   ├── controllers/
│   ├── services/
│   ├── functions/
│   ├── middlewares/
│   ├── utils/
│   └── types/
├── sql/
├── uploads/
├── func.yaml
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```
