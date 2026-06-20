# CareerPath AI Backend

Backend de `CareerPath AI`, proyecto para `HACK//UTEC`. Este servicio permite:

- registrar usuarios con rol `STUDENT` y `COMPANY`
- crear ofertas laborales
- crear postulaciones con CV en texto o PDF
- procesar el analisis de compatibilidad de forma asincrona
- exponer resultados privados al estudiante
- exponer ranking privado solo a la empresa

## 1. Arquitectura

Flujo principal:

`Frontend -> Backend API -> Object Storage -> OCI Queue -> OCI Function/Worker -> Groq API -> Oracle Database -> Backend API -> Frontend`

Responsabilidades:

- `Backend API`: autenticacion, validacion, autorizacion, carga de archivos, creacion de ofertas y postulaciones.
- `Object Storage`: almacenamiento del CV y PDF de la oferta.
- `OCI Queue`: desacopla la creacion de la postulacion del analisis IA.
- `OCI Function/Worker`: consume eventos, ejecuta el analisis y persiste resultados.
- `Groq API`: calcula compatibilidad, fortalezas, brechas y ruta de aprendizaje.
- `Oracle Database`: persistencia relacional y auditoria de procesamiento.

## 2. Requisitos previos

Necesitas tener instalado:

- `Node.js 20+`
- `npm`
- `Docker`
- una cuenta en `Groq Cloud`

Nota:

- En desarrollo local, este proyecto usa `STORAGE_DRIVER=local` y `QUEUE_DRIVER=local`.
- Oracle se puede levantar en Docker.
- No necesitas tener `sqlplus` instalado en macOS si lo ejecutarás dentro del contenedor Oracle.

## 3. Entrar al proyecto

```bash
cd "C:\Users\Darlene\Downloads\HACKATON_CLOUD\hackcloud\backend"
```

## 4. Levantar Oracle en Docker

### 4.1 Crear el contenedor

```bash
docker run -d \
  --name oracle-free \
  -p 1521:1521 \
  -e ORACLE_PWD=oracle \
  container-registry.oracle.com/database/free:latest
```

### 4.2 Esperar a que Oracle termine de iniciar

```bash
docker logs -f oracle-free
```

Cuando veas que la base ya esta lista, detienes el seguimiento con `Ctrl+C`.

## 5. Crear el esquema Oracle

### 5.1 Copiar el script SQL al contenedor

```bash
docker cp "C:\Users\Darlene\Downloads\HACKATON_CLOUD\hackcloud\backend\sql\schema.sql" oracle-free:/tmp/schema.sql
```

### 5.2 Entrar al contenedor

```bash
docker exec -it oracle-free bash
```

### 5.3 Abrir `sqlplus`

```bash
sqlplus system/oracle@localhost/FREEPDB1
```

### 5.4 Ejecutar el script

```sql
@/tmp/schema.sql
```

### 5.5 Verificar las tablas

```sql
SELECT table_name FROM user_tables;
```

Debes ver al menos estas tablas:

- `USERS`
- `JOB_OFFERS`
- `APPLICATIONS`
- `AI_ANALYSIS_RESULTS`
- `PROCESSING_EVENTS`

### 5.6 Salir de `sqlplus` y del contenedor

```sql
exit
```

```bash
exit
```

## 6. Crear y configurar `.env`

### 6.1 Crear el archivo

```bash
cp .env.example .env
```

### 6.2 Editar `.env`

Usa una configuracion minima como esta:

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

FUNCTION_POLL_INTERVAL_MS=3000
CORS_ORIGIN=*
```

## 7. Obtener la API key de Groq

### 7.1 Crear cuenta o iniciar sesion

Entra a:

- `https://console.groq.com`

### 7.2 Crear una API key

Ve a:

- `https://console.groq.com/keys`

Crea una nueva key y copiala en tu `.env`:

```env
GROQ_API_KEY=tu_api_key_real
```

Notas:

- Groq tiene `free tier`, pero no debes asumir uso gratuito ilimitado.
- Dependiendo del momento, puede haber creditos promocionales o limites del plan.

## 8. Instalar dependencias

```bash
npm install
```

## 9. Validar TypeScript

```bash
npm run check
```

## 10. Levantar la API

```bash
npm run dev
```

Si todo va bien, la API quedara escuchando en `http://localhost:3000`.

## 11. Verificar que la API responde

```bash
curl http://localhost:3000/health
```

Respuesta esperada:

```json
{"ok":true,"service":"CareerPath AI backend"}
```

## 12. Levantar el worker

Abre otra terminal y ejecuta:

```bash
npm run worker:dev
```

Este worker simula la `OCI Function` y consume los eventos de la cola local.

## 13. Probar el flujo completo

### 13.1 Registrar una empresa

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name":"UTEC Company",
    "email":"company@utec.pe",
    "password":"secret123",
    "role":"COMPANY"
  }'
```

### 13.2 Registrar un estudiante

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name":"Ana Student",
    "email":"ana@utec.pe",
    "password":"secret123",
    "role":"STUDENT"
  }'
```

### 13.3 Hacer login de la empresa

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email":"company@utec.pe",
    "password":"secret123"
  }'
```

Guarda el valor de `token` como `COMPANY_TOKEN`.

### 13.4 Hacer login del estudiante

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email":"ana@utec.pe",
    "password":"secret123"
  }'
```

Guarda el valor de `token` como `STUDENT_TOKEN`.

### 13.5 Crear una oferta laboral

```bash
curl -X POST http://localhost:3000/api/jobs/offers \
  -H "Authorization: Bearer COMPANY_TOKEN" \
  -F "title=Backend Engineer Intern" \
  -F "descriptionText=Buscamos estudiante con Node.js, Express, TypeScript, SQL, Docker y APIs REST."
```

Si quieres subir PDF:

```bash
curl -X POST http://localhost:3000/api/jobs/offers \
  -H "Authorization: Bearer COMPANY_TOKEN" \
  -F "title=Backend Engineer Intern" \
  -F "file=@./job-offer.pdf"
```

### 13.6 Crear una postulacion

```bash
curl -X POST http://localhost:3000/api/applications \
  -H "Authorization: Bearer STUDENT_TOKEN" \
  -F "offerId=1" \
  -F "cvText=Soy estudiante de ingenieria con experiencia en Node.js, Express, TypeScript, SQL y proyectos con Docker."
```

Si quieres subir PDF:

```bash
curl -X POST http://localhost:3000/api/applications \
  -H "Authorization: Bearer STUDENT_TOKEN" \
  -F "offerId=1" \
  -F "cvFile=@./cv.pdf"
```

### 13.7 Consultar el estado de la postulacion

```bash
curl http://localhost:3000/api/applications/1/status \
  -H "Authorization: Bearer STUDENT_TOKEN"
```

### 13.8 Consultar el resultado del estudiante

```bash
curl http://localhost:3000/api/applications/1/result \
  -H "Authorization: Bearer STUDENT_TOKEN"
```

El estudiante solo puede ver:

- porcentaje de compatibilidad
- fortalezas
- habilidades faltantes
- ruta de aprendizaje
- recomendacion final

### 13.9 Consultar postulaciones de la empresa

```bash
curl http://localhost:3000/api/company/offers/1/applications \
  -H "Authorization: Bearer COMPANY_TOKEN"
```

### 13.10 Consultar ranking privado de la empresa

```bash
curl http://localhost:3000/api/company/offers/1/ranking \
  -H "Authorization: Bearer COMPANY_TOKEN"
```

## 14. Reglas de privacidad

- Un estudiante solo puede ver sus propias postulaciones.
- Un estudiante no puede ver rankings globales.
- Solo usuarios con rol `COMPANY` pueden acceder al ranking privado.
- El `companySummary` solo se expone en endpoints de empresa.

## 15. Reintentos y resiliencia

- El analisis IA se ejecuta fuera del request HTTP.
- `llm.service.ts` implementa hasta `3` intentos contra Groq.
- El backoff es exponencial usando `GROQ_INITIAL_BACKOFF_MS`.
- Si Groq falla definitivamente, la postulacion pasa a estado `FAILED`.
- `PROCESSING_EVENTS` guarda estado, reintentos y ultimo error.
- `AI_ANALYSIS_RESULTS.RAW_RESPONSE` conserva la respuesta cruda del LLM para auditoria.

## 16. Comandos utiles

Modo desarrollo API:

```bash
npm run dev
```

Worker en desarrollo:

```bash
npm run worker:dev
```

Chequeo TypeScript:

```bash
npm run check
```

Build:

```bash
npm run build
```

Start compilado:

```bash
npm run start
```

Worker compilado:

```bash
npm run worker
```

## 17. Docker para API y worker

Si quieres levantar API y worker con Docker Compose:

```bash
docker compose up --build
```

Nota:

- Aun necesitas Oracle accesible y un `.env` correcto.
- En desarrollo local, el backend esta preparado para usar almacenamiento y cola en modo local.

## 18. Script SQL incluido

El archivo `C:\Users\Darlene\Downloads\HACKATON_CLOUD\hackcloud\backend\sql\schema.sql` crea:

- `USERS`
- `JOB_OFFERS`
- `APPLICATIONS`
- `AI_ANALYSIS_RESULTS`
- `PROCESSING_EVENTS`
- secuencias para IDs

## 19. Estructura del proyecto

```text
backend/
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
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```
