# Bloque 10 — Coach IA 21K + Supabase Edge Function (`ai-coach`)

## Que incluye este bloque

- **Edge Function segura** en `supabase/functions/ai-coach/index.ts` usando **`gemini-3.8-flash`** (configurable con `GEMINI_MODEL`).
  - Verifica la sesion autenticada del usuario (JWT de Supabase).
  - Oculta la `GEMINI_API_KEY` en el servidor (nunca se expone en el APK).
  - Unifica el **escáner nutricional con foto** (`action: "analyze_food"`) y el **Coach IA conversacional** (`action: "chat"`) con salida JSON estructurada.
- **Migración SQL** en `supabase/migrations/20261212000100_coach_ia_and_daily_adaptations.sql`:
  - `ajustes_rutina_diaria`: guarda adaptaciones SOLO para la fecha de hoy (ej: *"Día difícil"*), dejando intacto el plan semanal fijo.
  - `coach_mensajes`: historial persistente del chat del Coach IA con estado de cada propuesta confirmable.
  - Asegura las columnas `carbohidratos_estimados` y `proteinas_estimadas` en `food_logs`.
- **Botón flotante global del Coach** (`BotonFlotanteCoach`) en todas las pantallas principales de tabs.
- **Modo "Día difícil"** accesible desde Home (`¿Día difícil? Adaptar hoy con Coach`) y desde el encabezado del chat.

---

## Pasos para desplegar en Supabase (una sola vez)

### 1. Obtener tu API Key de Gemini
1. Ingresá a [Google AI Studio](https://aistudio.google.com/apikey).
2. Creá una API Key nueva.

### 2. Aplicar la migración SQL en tu proyecto Supabase
Podés hacerlo de dos formas:

- **Opción A (CLI de Supabase):**
  ```bash
  npx supabase login
  npx supabase link --project-ref TU_PROJECT_REF
  npx supabase db push
  ```
- **Opción B (Dashboard Web — 30 segundos):**
  1. Entrá a tu proyecto en [supabase.com](https://supabase.com) → **SQL Editor**.
  2. Copiá y ejecutá el contenido completo de `supabase/migrations/20261212000100_coach_ia_and_daily_adaptations.sql`.

### 3. Configurar el secreto de Gemini y desplegar la Edge Function
Ejecutá estos comandos desde `C:\Users\Compumax\21K`:

```bash
npx supabase secrets set GEMINI_API_KEY="TU_CLAVE_DE_GEMINI"
npx supabase functions deploy ai-coach
```

*(Opcional: si algún día querés cambiar de modelo sin recompilar la app, solo ejecutás `npx supabase secrets set GEMINI_MODEL="gemini-3.8-flash"`).*

### 4. Compilar el nuevo APK con EAS
Como la API Key vive en Supabase (y NO en el teléfono), ya no hace falta cargar claves de Gemini en EAS:

```bash
npx eas-cli build -p android --profile preview
```
