-- La migracion original de food_logs no incluia las columnas de macros que la app inserta.
-- "if not exists" permite aplicarla tambien en bases donde se agregaron a mano.
alter table public.food_logs
  add column if not exists carbohidratos_estimados integer not null default 0,
  add column if not exists proteinas_estimadas integer not null default 0;

alter table public.food_logs
  drop constraint if exists food_logs_valores_no_negativos;

alter table public.food_logs
  add constraint food_logs_valores_no_negativos check (
    calorias_estimadas >= 0
    and carbohidratos_estimados >= 0
    and proteinas_estimadas >= 0
  );
