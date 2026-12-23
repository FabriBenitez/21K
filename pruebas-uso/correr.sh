#!/usr/bin/env bash
# Levanta un Supabase de prueba local (Postgres + Auth + PostgREST), compila la app y corre los recorridos.
# No usa ni toca el Supabase real. Uso: bash pruebas-uso/correr.sh [filtro]
# FALTA_COMPILAR=0 reutiliza la compilacion anterior.
set -euo pipefail
AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(dirname "$AQUI")"
export DIR_PRUEBAS="${DIR_PRUEBAS:-/tmp/21k-pruebas}"
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
CLAVE_JWT=clave-local-solo-para-pruebas-con-32-caracteres-o-mas
mkdir -p "$DIR_PRUEBAS/auth" "$DIR_PRUEBAS/pgrst"
chmod 755 "$DIR_PRUEBAS"
cd "$DIR_PRUEBAS"

if [ ! -x pgrst/postgrest ]; then
  curl -fsSL https://github.com/PostgREST/postgrest/releases/download/v13.0.4/postgrest-v13.0.4-linux-static-x86-64.tar.xz | tar xJ -C pgrst
fi
if [ ! -x auth/auth ]; then
  curl -fsSL https://github.com/supabase/auth/releases/download/v2.180.0/auth-v2.180.0-x86.tar.gz | tar xz -C auth
fi

compilar() {
  [ "${FALTA_COMPILAR:-1}" = 0 ] && return
  (cd "$REPO" && EXPO_PUBLIC_SUPABASE_URL=http://localhost:54321 EXPO_PUBLIC_SUPABASE_ANON_KEY=anonkey \
    EXPO_NO_TELEMETRY=1 CI=1 npx expo export -p web --output-dir "$DIR_PRUEBAS/dist") >"$DIR_PRUEBAS/compilar.log" 2>&1
  # Alert.alert no hace nada en web: se reemplaza para poder leer los avisos y tocar sus botones.
  node "$AQUI/interceptar-alertas.js"
}
compilar &
COMPILACION=$!

PIDS=()
terminar() {
  kill "${PIDS[@]}" 2>/dev/null || true
  su postgres -c "$PG_BIN/pg_ctl -D $DIR_PRUEBAS/pg -m immediate stop" >/dev/null 2>&1 || true
}
trap terminar EXIT

# La base se crea de cero en cada corrida.
rm -rf "$DIR_PRUEBAS/pg"
install -d -o postgres "$DIR_PRUEBAS/pg"
su postgres -c "$PG_BIN/initdb -D $DIR_PRUEBAS/pg -A trust" >/dev/null
su postgres -c "$PG_BIN/pg_ctl -D $DIR_PRUEBAS/pg -o '-p 5499 -k /tmp' -l $DIR_PRUEBAS/pg/servidor.log -w start" >/dev/null
SQL="psql -q -h /tmp -p 5499 -U postgres -v ON_ERROR_STOP=1"
$SQL -c "create database app"
$SQL -d app -f "$AQUI/init.sql"

export GOTRUE_DB_DRIVER=postgres GOTRUE_JWT_SECRET=$CLAVE_JWT GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_EXP=3600 \
  DATABASE_URL="postgres://supabase_auth_admin:x@127.0.0.1:5499/app?sslmode=disable" \
  GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_SITE_URL=http://localhost API_EXTERNAL_URL=http://localhost:54321 \
  GOTRUE_API_HOST=127.0.0.1 PORT=9999 GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
  GOTRUE_DB_MIGRATIONS_PATH="$DIR_PRUEBAS/auth/migrations"
(cd auth && ./auth migrate) >auth.log 2>&1
for archivo in "$REPO"/supabase/migrations/*.sql "$REPO/supabase/seed.sql"; do
  PGOPTIONS='-c client_min_messages=warning' $SQL -d app -f "$archivo"
done

(cd auth && exec ./auth serve) >>auth.log 2>&1 & PIDS+=($!)
PGRST_DB_URI="postgres://authenticator:x@127.0.0.1:5499/app" PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon \
  PGRST_JWT_SECRET=$CLAVE_JWT PGRST_SERVER_PORT=3001 ./pgrst/postgrest >pgrst.log 2>&1 & PIDS+=($!)
node "$AQUI/puerta-enlace.js" & PIDS+=($!)

wait $COMPILACION || { tail -20 compilar.log; exit 1; }
node "$AQUI/recorridos.js" "${1:-}"
