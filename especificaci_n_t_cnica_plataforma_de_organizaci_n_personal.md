# Especificación de Proyecto: Plataforma de Organización Personal (LifeOS)

## 1. Contexto y Objetivo
Construir una aplicación personal de productividad y organización ("LifeOS") que centralice **tareas, calendario, notas y recordatorios**. 
La aplicación debe funcionar en simultáneo en **PC (navegador)** y **iPhone (como PWA instalable)** con sincronización en tiempo real y un motor de recordatorios confiable en segundo plano a **costo $0** (sin requerir tarjeta de crédito en la nube).

---

## 2. Arquitectura Técnica (Stack Híbrido)

El proyecto se dividirá en un monorepo con dos aplicaciones independientes:

1. **Frontend PWA (`/apps/web`):**
   - **Framework:** React + TypeScript + Vite (o Next.js en modo export estático).
   - **Estilos:** Tailwind CSS + componentes accesibles (ej. shadcn/ui o Lucide Icons).
   - **Estado y Sincronización:** SDK oficial de Firebase (`firebase/auth` y `firebase/firestore`) usando `onSnapshot` para sincronización en tiempo real y persistencia offline habilitada.
   - **Hosting:** Firebase Hosting (plan Spark) o Cloudflare Pages.

2. **Motor de Recordatorios (`/apps/reminder-worker`):**
   - **Plataforma:** Cloudflare Workers con **Cron Triggers** (plan gratuito).
   - **Frecuencia:** Ejecución cada 1 minuto (`* * * * *`).
   - **Conexión a DB:** Comunicación directa con la **API REST de Firestore** (NO usar `firebase-admin` por incompatibilidad/peso en entornos Edge). Autenticación mediante **Web Crypto API** firmando un JWT (RS256) con una Service Account de Google para obtener un `access_token` OAuth2.
   - **Canales de Notificación:** 
     - **Email:** API de Resend (`POST https://api.resend.com/emails`).
     - **Mensajería (opcional/respaldo):** Telegram Bot API (`sendMessage`).

---

## 3. Modelado de Datos (Cloud Firestore)

Usar **colecciones raíz planas** para optimizar las consultas del Cron Worker y minimizar lecturas. **Regla estricta:** Todas las fechas y horas deben almacenarse en **UTC** (Timestamp de Firestore o ISO 8601). El frontend es responsable de convertir a la zona horaria local del usuario.

### Colección: `tasks`
```json
{
  "title": "string (requerido)",
  "description": "string (opcional, soporta Markdown)",
  "status": "TODO | DOING | DONE",
  "priority": "LOW | MEDIUM | HIGH",
  "dueDate": "Timestamp (UTC, opcional)",
  "createdAt": "Timestamp (UTC)",
  "updatedAt": "Timestamp (UTC)"
}
```

### Colección: `notes`
```json
{
  "title": "string",
  "content": "string (Markdown)",
  "tags": ["string"],
  "pinned": "boolean",
  "createdAt": "Timestamp (UTC)",
  "updatedAt": "Timestamp (UTC)"
}
```

### Colección: `reminders`
*Nota: Esta es la única colección que consulta el Cloudflare Worker.*
```json
{
  "targetId": "string (opcional, ID de tarea o nota asociada)",
  "targetType": "TASK | NOTE | STANDALONE",
  "title": "string (texto principal del aviso)",
  "message": "string (detalle adicional)",
  "triggerAt": "Timestamp (UTC, fecha y hora exacta de disparo)",
  "status": "PENDING | SENT | FAILED",
  "channel": "EMAIL | TELEGRAM | BOTH",
  "recurrence": "NONE | DAILY | WEEKLY | MONTHLY",
  "createdAt": "Timestamp (UTC)"
}
```

### Índice Compuesto Obligatorio en Firestore
Crear en `firestore.indexes.json` para habilitar la consulta del Worker:
- Colección: `reminders`
- Campos: `status` (ASCENDING) + `triggerAt` (ASCENDING)

---

## 4. Especificación del Motor de Recordatorios (Cloudflare Worker)

El Worker debe implementar el handler `scheduled(event, env, ctx)` siguiendo este flujo estricto:

1. **Autenticación:** Generar un JWT firmado con RS256 usando `env.FIREBASE_CLIENT_EMAIL` y `env.FIREBASE_PRIVATE_KEY` (via `crypto.subtle`) e intercambiarlo en `https://oauth2.googleapis.com/token` por un `access_token`.
2. **Consulta Filtrada:** Ejecutar un `POST` al endpoint `:runQuery` de Firestore filtrando documentos de `reminders` donde:
   - `status == "PENDING"`
   - `triggerAt <= NOW_UTC`
3. **Corte Temprano:** Si no hay resultados, finalizar ejecución inmediatamente.
4. **Idempotencia (Anti-Spam):** Por cada recordatorio vencido, actualizar primero su documento en Firestore (`PATCH`):
   - Si `recurrence == "NONE"`: cambiar `status` a `"SENT"`.
   - Si `recurrence != "NONE"`: calcular la próxima fecha según la regla (`DAILY`, `WEEKLY`, `MONTHLY`), actualizar `triggerAt` y mantener `status` en `"PENDING"`.
5. **Despacho:** Enviar el aviso según el campo `channel`:
   - `EMAIL`: Llamada `fetch` a Resend API usando `env.RESEND_API_KEY` y `env.USER_EMAIL`.
   - `TELEGRAM`: Llamada `fetch` a Telegram Bot API usando `env.TELEGRAM_BOT_TOKEN` y `env.TELEGRAM_CHAT_ID`.

---

## 5. Seguridad (Firestore Security Rules)

Como es una aplicación de uso personal, la base de datos debe quedar bloqueada exclusivamente para el UID del dueño. Crear archivo `firestore.rules`:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == "REEMPLAZAR_CON_UID_PERSONAL";
    }
  }
}
```

---

## 6. Requisitos del Frontend (PWA)

1. **Autenticación:** Pantalla de login simple con Firebase Auth (Google Sign-In o Email/Password).
2. **Dashboard Principal (Responsive):**
   - Vista unificada para PC (layout de columnas) y móvil (navegación inferior tipo app nativa).
   - Secciones: **Tareas** (lista/tablero rápido), **Calendario** (vista mensual/semanal alimentada por `dueDate` de `tasks` y `triggerAt` de `reminders`), **Notas** (editor rápido con soporte Markdown y etiquetas) y **Recordatorios** (gestor de avisos pendientes y enviados).
3. **Soporte PWA para iOS:**
   - Archivo `manifest.json` configurado con `display: "standalone"`, íconos en múltiples resoluciones y colores de tema.
   - Meta etiquetas específicas de Apple (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-touch-icon`).

---

## 7. Plan de Ejecución Paso a Paso (Instrucciones para el Agente)

Por favor, ejecuta el desarrollo en las siguientes fases secuenciales, validando cada una antes de pasar a la siguiente:

- **Fase 1: Estructura y Configuración**
  - Inicializar la estructura de carpetas (`/apps/web` y `/apps/reminder-worker`).
  - Crear archivos de configuración base: `wrangler.toml`, `firestore.rules`, `firestore.indexes.json` y archivos `.env.example` documentando todas las variables necesarias.
- **Fase 2: Motor de Recordatorios (Core)**
  - Implementar el Cloudflare Worker en TypeScript con el módulo de autenticación JWT (Web Crypto API), el cliente REST de Firestore y los conectores de Resend y Telegram.
  - Incluir un endpoint HTTP opcional (solo para desarrollo local) que permita disparar manualmente el proceso de revisión para pruebas.
- **Fase 3: Frontend MVP**
  - Configurar React + Vite + Tailwind + Firebase SDK.
  - Implementar Auth, CRUD completo de Tareas, Notas y Recordatorios con sincronización en tiempo real (`onSnapshot`) y manejo correcto de zonas horarias (Local <-> UTC).
- **Fase 4: Calendario y PWA**
  - Integrar la vista de calendario.
  - Configurar `manifest.json`, Service Worker básico y optimizaciones visuales para pantalla táctil de iPhone.