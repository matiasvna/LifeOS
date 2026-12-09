# LifeOS

Plataforma web y PWA **multi-tenant por invitación** para centralizar la organización personal: **tareas por carpetas, calendario, notas en Markdown y recordatorios programados** con sincronización en tiempo real entre escritorio y dispositivos móviles.

---

## Propósito y Capacidades

LifeOS está pensada como un entorno único de productividad diaria, diseñado para separar contextos de vida (trabajo, personal, hogar, estudio) sin mezclar prioridades y garantizar avisos confiables en segundo plano sin depender de que la aplicación esté abierta.

- **Tareas con Carpetas:** vista en tablero Kanban (`TODO`, `DOING`, `DONE`) y lista compacta, prioridades, fechas límite, descripciones en Markdown y organización mediante carpetas con código de color. En la pantalla de inicio es posible ocultar o mostrar carpetas temporalmente (por ejemplo, ocultar tareas laborales durante el fin de semana).
- **Calendario Integrado:** vista mensual y semanal alimentada automáticamente por vencimientos de tareas y disparos de recordatorios, con agenda diaria interactiva.
- **Notas Markdown:** editor rápido con vista previa en vivo, etiquetas, búsqueda instantánea y notas fijadas.
- **Motor de Recordatorios en Segundo Plano:** avisos únicos o recurrentes (`DAILY`, `WEEKLY`, `MONTHLY`) con despacho por **Email** (Brevo o Resend) y/o **Telegram** privado por usuario.
- **PWA Instalable (Desktop & iOS):** manifest standalone, Service Worker para caché del shell y persistencia offline en IndexedDB.
- **Acceso Multi-Tenant por Invitación:** autenticación con Google controlada mediante lista blanca administrable desde la propia aplicación, más un modo **Vista Previa (Demo)** de solo lectura sin escrituras en base de datos.

---

## Arquitectura

El proyecto sigue una arquitectura híbrida en **monorepo** separando la interfaz reactiva del motor de ejecución periódica:

```text
├── apps/
│   ├── web/                 # Frontend PWA (React, TypeScript, Vite, Tailwind CSS, Firebase SDK)
│   └── reminder-worker/     # Motor de recordatorios (Cloudflare Workers + Cron Triggers)
├── firebase.json            # Reglas, índices y configuración de Hosting
├── firestore.rules          # Aislamiento multi-tenant y control de acceso por lista blanca
├── firestore.indexes.json   # Índices compuestos para consultas de recordatorios
└── .firebaserc.example      # Plantilla para vincular el proyecto Firebase
```

### Decisiones de Diseño

1. **Aislamiento Multi-Tenant en Cloud Firestore**
   - Cada usuario autorizado dispone de su propio espacio aislado bajo `/users/{uid}/tasks`, `/users/{uid}/folders`, `/users/{uid}/notes` y `/users/{uid}/settings/notifications`.
   - Los recordatorios se almacenan en la colección raíz `/reminders` etiquetados con `userId`, `recipientEmail` y `recipientTelegramChatId` (opcional). Esto permite que el Worker resuelva todos los avisos pendientes en **una única consulta indexada por minuto** (`status == "PENDING"` y `triggerAt <= NOW_UTC`), manteniendo el aislamiento por usuario reforzado en `firestore.rules`.
   - Las reglas de seguridad validan en el servidor que cada usuario solo pueda leer y modificar sus propios recursos y que `recipientEmail` coincida con su correo autenticado.

2. **Control de Acceso Dinámico (`allowedUsers`)**
   - El acceso está regido por la colección `/allowedUsers/{email}` (documento indexado por email en minúsculas).
   - La cuenta con `role: "admin"` dispone de un panel discreto dentro de la app para autorizar o revocar cuentas de Google en tiempo real sin redeploy ni edición manual de reglas.

3. **Motor Edge sin Dependencias Pesadas (`apps/reminder-worker`)**
   - Ejecuta un Cron Trigger cada minuto (`* * * * *`) en Cloudflare Workers comunicándose directamente con la **API REST de Firestore**.
   - Autentica mediante **Web Crypto API** (`crypto.subtle`) firmando JWTs con **RS256** e intercambiándolos por tokens OAuth2.
   - **Idempotencia anti-spam:** antes de despachar cada notificación, actualiza primero el estado del documento en Firestore (`SENT` para avisos únicos o cálculo de la próxima fecha UTC para recurrentes), evitando envíos duplicados ante reintentos o latencias de red.

4. **Estandarización Horaria (UTC ↔ Local)**
   - Todas las fechas y horas se persisten estrictamente en **UTC** (`Timestamp` de Firestore). El frontend convierte automáticamente hacia y desde la zona horaria local del dispositivo del usuario.

---

## Desarrollo Local

```bash
npm install
npm run dev:web
```

La aplicación queda disponible en `http://localhost:5173`. Desde la pantalla de inicio se puede ingresar a la **Vista Previa (Demo)** sin configurar credenciales.

Scripts útiles desde la raíz:

- `npm run dev:web` — inicia el servidor de desarrollo de la PWA.
- `npm run dev:worker` — levanta el Worker en modo local con Wrangler.
- `npm run typecheck` — ejecuta validación de tipos TypeScript en ambos workspaces.
- `npm run build` — genera el bundle de producción de la PWA.

---

## Despliegue

### 1. Firebase (Auth, Firestore y Hosting)

1. Creá un proyecto en [Firebase Console](https://console.firebase.google.com/) y habilitá **Authentication (Google)** y **Cloud Firestore**.
2. Copiá `.firebaserc.example` a `.firebaserc` y `apps/web/.env.example` a `apps/web/.env.local` completando las variables del SDK web *(ambos archivos están ignorados por Git)*.
3. En Firestore, creá el documento inicial del administrador en `allowedUsers`:
   - **Document ID:** `tu-correo-admin@gmail.com` (en minúsculas)
   - **Campos:** `email: "tu-correo-admin@gmail.com"`, `role: "admin"`, `note: "Cuenta principal"`
4. Compilá y desplegá reglas, índices y Hosting:
   ```bash
   npm run build
   npx firebase-tools login
   npx firebase-tools deploy
   ```

### 2. Cloudflare Workers (Motor de Recordatorios)

Generá una clave privada de Service Account desde Firebase Console y cargá los secretos del Worker:

```bash
cd apps/reminder-worker
npx wrangler secret put FIREBASE_PROJECT_ID
npx wrangler secret put FIREBASE_CLIENT_EMAIL
npx wrangler secret put FIREBASE_PRIVATE_KEY
npx wrangler secret put APP_URL

# Email (Brevo como proveedor principal, o Resend como alternativa)
npx wrangler secret put BREVO_API_KEY
npx wrangler secret put BREVO_SENDER_EMAIL
# Alternativa: RESEND_API_KEY y RESEND_FROM_EMAIL

# Telegram (opcional, 1 bot compartido con chats privados 1-a-1 por usuario)
npx wrangler secret put TELEGRAM_BOT_TOKEN

npm run deploy
```

### 3. Instalación en iPhone (PWA)

Abrí la URL desplegada desde **Safari** → botón **Compartir** → **"Agregar a pantalla de inicio"**.
