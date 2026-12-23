# Pruebas de uso

Recorridos que usan la app como la usaría una persona (registrarse, cargar una corrida, editar una sesión de
gym, sacar la foto de una comida, quedarse sin internet) y revisan lo que se ve en pantalla y lo que quedó
guardado.

```bash
npm ci
bash pruebas-uso/correr.sh          # todos (1 a 2 minutos)
bash pruebas-uso/correr.sh comida   # solo los que dicen "comida"
```

- Corre en Linux como root, con PostgreSQL 16, Node y Playwright (con Chromium) instalados. La primera vez baja
  PostgREST y Supabase Auth de GitHub.
- Levanta una base nueva con las migraciones de `supabase/`. **No toca el Supabase real.**
- Las respuestas de la IA están simuladas: no gasta cuota de Gemini ni prueba la calidad de sus respuestas.
- Prueba la versión web de la app. La cámara real, las notificaciones, la vibración, los links de los correos y
  el ingreso con Google hay que probarlos en el celular.
- Si algo falla, deja una captura `falla-*.png` en `/tmp/21k-pruebas`.
