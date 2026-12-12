begin;

-- Asegurar columnas de macronutrientes en food_logs por compatibilidad con entornos previos
alter table public.food_logs
  add column if not exists carbohidratos_estimados integer not null default 0,
  add column if not exists proteinas_estimadas integer not null default 0;

-- ============================================================================
-- 1. Ajustes diarios de rutina (adaptaciones SOLO para una fecha puntual)
--    Permite adaptar hoy (ej: "dia dificil") sin modificar el plan semanal fijo
-- ============================================================================
create table if not exists public.ajustes_rutina_diaria (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  fecha date not null,
  modo text not null default 'adaptado'
    check (modo in ('adaptado', 'minimo_viable', 'recuperacion_activa', 'descanso')),
  motivo text,
  resumen text not null,
  gym_desactivado boolean not null default false,
  gym_notas text,
  gym_ejercicios jsonb,
  running_desactivado boolean not null default false,
  running_tipo public.tipo_running,
  running_distancia_km numeric(6, 2)
    check (running_distancia_km is null or (running_distancia_km > 0 and running_distancia_km <= 200)),
  running_detalle text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, fecha)
);

create index if not exists idx_ajustes_rutina_diaria_user_fecha
  on public.ajustes_rutina_diaria (user_id, fecha desc);

drop trigger if exists trg_set_updated_at_ajustes_rutina_diaria on public.ajustes_rutina_diaria;
create trigger trg_set_updated_at_ajustes_rutina_diaria
before update on public.ajustes_rutina_diaria
for each row execute function public.set_updated_at();

alter table public.ajustes_rutina_diaria enable row level security;

drop policy if exists ajustes_rutina_diaria_select_own on public.ajustes_rutina_diaria;
create policy ajustes_rutina_diaria_select_own
  on public.ajustes_rutina_diaria
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists ajustes_rutina_diaria_insert_own on public.ajustes_rutina_diaria;
create policy ajustes_rutina_diaria_insert_own
  on public.ajustes_rutina_diaria
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists ajustes_rutina_diaria_update_own on public.ajustes_rutina_diaria;
create policy ajustes_rutina_diaria_update_own
  on public.ajustes_rutina_diaria
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists ajustes_rutina_diaria_delete_own on public.ajustes_rutina_diaria;
create policy ajustes_rutina_diaria_delete_own
  on public.ajustes_rutina_diaria
  for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.ajustes_rutina_diaria to authenticated;

-- ============================================================================
-- 2. Historial de mensajes del Coach IA 21K
-- ============================================================================
create table if not exists public.coach_mensajes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  rol text not null check (rol in ('user', 'assistant')),
  contenido text not null,
  propuesta jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_coach_mensajes_user_created
  on public.coach_mensajes (user_id, created_at asc);

alter table public.coach_mensajes enable row level security;

drop policy if exists coach_mensajes_select_own on public.coach_mensajes;
create policy coach_mensajes_select_own
  on public.coach_mensajes
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists coach_mensajes_insert_own on public.coach_mensajes;
create policy coach_mensajes_insert_own
  on public.coach_mensajes
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists coach_mensajes_update_own on public.coach_mensajes;
create policy coach_mensajes_update_own
  on public.coach_mensajes
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists coach_mensajes_delete_own on public.coach_mensajes;
create policy coach_mensajes_delete_own
  on public.coach_mensajes
  for delete
  to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.coach_mensajes to authenticated;

commit;
