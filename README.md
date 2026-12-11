# ⚡ Trivia Arena IA — Telegram Mini App (\$0 de inversión)

Mini App de Telegram rápida, segura y lista para crecer y monetizar sin gastar dinero:
- **Backend seguro oculto** en Cloudflare Pages Functions (`/api/*`) — tu clave de Gemini jamás queda expuesta en el navegador.
- **Validación criptográfica oficial de Telegram (`initData` HMAC-SHA256)** + **verificación de puntajes en servidor** (anti-trampa).
- **Salas Multijugador Reales** compartibles con enlace `?startapp=room_XXXXXX` + **Reto Diario Global** + **Liga Semanal del Grupo** + **Modo Práctica vs IA**.
- **Mecánicas adictivas:** Rachas multiplicadoras (`x1.2`, `x1.5`, `x2.0`), comodines (`50/50`, `+5s`, `x2`), micro-datos curiosos de Gemini y audio Web Audio nativo ultra liviano.
- **Monetización lista:** **Adsgram** (anuncios voluntarios por recompensas) + **Telegram Stars (`XTR`)** con webhook automático para acreditar Arena PRO y packs de comodines.

---

## 1. Probar HOY en tu PC (en 1 minuto)

1. Copiá `.env.example` y renombralo a `.env.local`.
2. (Opcional) Pegá tu clave gratuita de [Google AI Studio](https://aistudio.google.com/apikey) en `GEMINI_API_KEY=`. *(Si la dejás vacía igual funciona en modo demo para probar todo).*
3. Abrí una terminal en esta carpeta y corré:
   ```powershell
   npm.cmd run dev
   ```
4. Abrí `http://localhost:5173`.
   - **Tip multijugador local:** Creá una sala, copiá el código (ej. `A7K9P2`), abrí una **segunda pestaña** en `http://localhost:5173/?room=A7K9P2`, poné otro nombre y jugá las mismas preguntas para ver el podio real actualizarse.

---

## 2. Crear tu Bot y Mini App con `@BotFather` (Gratis)

> **Aclaración importante:** `@BotFather` es el bot oficial **de Telegram** (con tilde azul). No es tuyo; es la "fábrica oficial" donde vos chateás para crear **tu propio bot** (por ejemplo `@trivia_arena_ia_bot`).

1. Buscá **`@BotFather`** en Telegram (verificado con tilde azul) y tocá **Iniciar**.
2. Enviá `/newbot`:
   - Nombre visible: `Trivia Arena IA`
   - Usuario único terminado en `bot`: ej. `trivia_arena_ar_bot`
   - **Guardá el Token** que te entrega (`123456789:AAF...`) — nunca lo compartas en público.
3. Cuando ya tengas tu URL HTTPS de Cloudflare Pages (paso 4), enviá `/newapp` a `@BotFather`:
   - Elegí tu bot.
   - Título: `Trivia Arena IA`
   - Descripción: `Desafiá a tu grupo con trivias creadas por IA sobre cualquier tema.`
   - Subí una imagen de portada de `640×360` px.
   - **Web App URL:** pegá `https://tu-proyecto.pages.dev`
   - Nombre corto (sin espacios): `jugar`
   - `@BotFather` te dará tu link oficial: `https://t.me/tu_bot/jugar`

---

## 3. Conectar Base de Datos Gratis en Supabase (\$0)

1. Creá cuenta gratis (sin tarjeta) en [supabase.com](https://supabase.com/) y creá un proyecto nuevo.
2. En el menú izquierdo entrá a **SQL Editor → New Query**.
3. Copiá y pegá todo el contenido de `supabase/schema.sql` y tocá **Run**.
4. Entrá a **Project Settings → API** y copiá:
   - `Project URL` → va en `SUPABASE_URL`
   - `service_role` secret key → va en `SUPABASE_SERVICE_ROLE_KEY` *(solo en backend, nunca en frontend).*

---

## 4. Subir gratis a internet con HTTPS en Cloudflare Pages (\$0, sin tarjeta)

1. Subí este proyecto a un repositorio gratis de **GitHub** (asegurate de NO subir `.env.local`; `.gitignore` ya lo bloquea).
2. Entrá a [dash.cloudflare.com](https://dash.cloudflare.com/) (plan gratis, sin tarjeta) → **Workers & Pages → Create → Pages → Connect to Git**.
3. Elegí tu repo y configurá:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. En **Settings → Environment Variables (Production)** agregá tus secretos:
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL` = `gemini-flash-lite-latest`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_BOT_USERNAME` = `tu_bot_sin_arroba`
   - `TELEGRAM_APP_SHORT_NAME` = `jugar`
   - `TELEGRAM_WEBHOOK_SECRET` = *(inventá una clave larga cualquiera)*
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - *(Opcional monetización anuncios)* `VITE_ADSGRAM_BLOCK_ID`
5. Tocá **Save and Deploy**. En menos de 1 minuto tenés tu app HTTPS en `https://tu-proyecto.pages.dev` con frontend y backend (`/api/*`) en el mismo dominio.

---

## 5. Activar el Webhook del Bot (para `/start` y cobros con Telegram Stars)

Una vez subida a Cloudflare Pages, registrá el webhook pegando esta URL en tu navegador (reemplazando tus datos):

```text
https://api.telegram.org/bot<TU_BOT_TOKEN>/setWebhook?url=https://<TU-PROYECTO>.pages.dev/api/telegram/webhook&secret_token=<TU_WEBHOOK_SECRET>
```

Cuando responda `{"ok":true,"result":true}`, tu bot ya responde `/start` y procesa automáticamente los pagos reales con **Telegram Stars (`XTR`)**.
