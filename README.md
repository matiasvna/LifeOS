# LifeOS · B1GLIFE

Plataforma **multi-tenant por invitación** de productividad y organización (**Tareas con carpetas, Calendario, Notas Markdown y Recordatorios**) diseñada para funcionar en simultáneo en **PC (navegador)** y **iPhone (PWA instalable)** con sincronización en tiempo real y motor de recordatorios en segundo plano a **costo $0**.

## Arquitectura

```text
├── apps/
│   ├── web/                 # Frontend PWA (React + TypeScript + Vite + Tailwind + Firebase)
│   └── reminder-worker/     # Motor de Recordatorios (Cloudflare Workers + Cron cada 1 min)
├── firebase.json            # Configuración de Firestore + Hosting
├── firestore.rules          # Reglas multi-tenant + lista blanca dinámica (`allowedUsers`)
├── firestore.indexes.json   # Índices compuestos para `reminders`
└── .firebaserc.example      # Plantilla para vincular tu proyecto Firebase
```

### Aislamiento Multi-Tenant
- Cada usuario autorizado tiene su propio espacio privado en `/users/{uid}/tasks`, `/users/{uid}/folders` y `/users/{uid}/notes`.
- Los recordatorios viven en `/reminders` vinculados estrictamente a `userId` y `recipientEmail` (validado contra el email verificado de Firebase Auth en `firestore.rules`), permitiendo que el Cloudflare Worker procese todos los avisos con una sola consulta por minuto y envíe cada correo al dueño del recordatorio.
- La lista blanca se administra en `/allowedUsers/{email}` desde el ícono discreto de **Accesos** (escudo) visible únicamente para la cuenta con `role: "admin"`.

## 1. Inicio Rápido (Modo Demo Local)

```bash
npm install
npm run dev:web
```

Abrí `http://localhost:5173` y tocá **"Explorar sin cuenta (Modo Demo local)"**.

## 2. Configurar Firebase (Plan Spark · $0)

1. Creá un proyecto en [Firebase Console](https://console.firebase.google.com/).
2. Habilitá **Authentication** (Google y/o Email/Password) y **Cloud Firestore**.
3. Copiá `.firebaserc.example` a `.firebaserc` y `apps/web/.env.example` a `apps/web/.env.local` con tus credenciales web *(ambos archivos están ignorados por Git)*.
4. En Firestore Console, creá manualmente el primer documento de administrador en la colección `allowedUsers`:
   - **Document ID:** `tu-correo-admin@gmail.com` (en minúsculas)
   - **Campos:** `email: "tu-correo-admin@gmail.com"`, `role: "admin"`, `note: "Cuenta principal"`
5. Desplegá reglas, índices y Hosting:
   ```bash
   npm run build
   npx firebase-tools login
   npx firebase-tools deploy
   ```
   A partir de ahí podés habilitar o revocar otros correos directamente desde el botón de **Accesos** (ícono de escudo) dentro de la app.

## 3. Configurar el Motor de Recordatorios (Cloudflare Workers)

1. En *Firebase Console → Configuración del proyecto → Cuentas de servicio*, generá una clave privada (JSON) para obtener `project_id`, `client_email` y `private_key`.
2. Subí los secretos en Cloudflare:
   ```bash
   cd apps/reminder-worker
   npx wrangler secret put FIREBASE_PROJECT_ID
   npx wrangler secret put FIREBASE_CLIENT_EMAIL
   npx wrangler secret put FIREBASE_PRIVATE_KEY
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put RESEND_FROM_EMAIL   # Con dominio verificado para entregar a múltiples usuarios
   npx wrangler secret put APP_URL             # Ej: https://tu-proyecto.web.app
   npm run deploy
   ```

## 4. Instalar en iPhone (PWA)

Abrí tu URL desplegada desde **Safari** en tu iPhone → botón **Compartir** → **"Agregar a pantalla de inicio"**.
