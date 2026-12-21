# Configuracion de Supabase

## Variables de entorno

Crear `.env.local` en la raiz del proyecto:

```env
EXPO_PUBLIC_SUPABASE_URL=https://TU_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=TU_ANON_PUBLIC_KEY
SUPABASE_PROJECT_REF=TU_PROJECT_REF
SUPABASE_ACCESS_TOKEN=TU_PERSONAL_ACCESS_TOKEN
```

## Donde obtener cada valor

1. `EXPO_PUBLIC_SUPABASE_URL`
- Supabase: `Project Settings > API > Project URL`
- Ejemplo: `https://abcdefghijklmno.supabase.co`

2. `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- Supabase: `Project Settings > API > Project API keys > anon public`
- Es la clave publica para cliente.

3. `SUPABASE_PROJECT_REF`
- Supabase: `Project Settings > General > Reference ID`
- Tambien aparece en la URL del dashboard del proyecto.

4. `SUPABASE_ACCESS_TOKEN`
- Supabase (cuenta personal): `Account Settings > Access Tokens`
- Crear token nuevo para uso local (ejemplo: `codex-local-dev`).
- El valor se muestra una sola vez al crearlo. Si no lo copiaste, crea uno nuevo.

## Seguridad

- `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` pueden vivir en cliente.
- Nunca exponer `service_role` en la app de React Native.
- El token personal (`SUPABASE_ACCESS_TOKEN`) solo se usa para tareas de administracion/migraciones.

## Analisis de comidas con IA (Edge Function)

La foto de la comida se analiza en la Edge Function `supabase/functions/estimar-calorias`,
no en la app. Asi la API key de Gemini nunca viaja dentro del APK.

1. Guardar la key como secret del proyecto (una sola vez):

```bash
npx supabase secrets set GEMINI_API_KEY=TU_API_KEY_DE_GEMINI
# Opcional: cambiar el modelo sin redeployar codigo
npx supabase secrets set GEMINI_MODEL=gemini-3.5-flash
```

2. Desplegar la funcion:

```bash
npx supabase functions deploy estimar-calorias
```

3. Aplicar la migracion de macros de `food_logs`:

```bash
npx supabase db push
```

- `EXPO_PUBLIC_GEMINI_API_KEY` ya no se usa: borrala de `.env.local`.
- Si esa key estuvo en un APK distribuido, conviene rotarla en Google AI Studio.
- La funcion exige un usuario logueado (JWT de Supabase), asi que nadie externo puede usarla con tu cuota.
