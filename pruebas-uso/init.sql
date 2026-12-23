create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit password 'x'; grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login superuser password 'x';
create schema auth authorization supabase_auth_admin; create schema extensions;
alter role supabase_auth_admin set search_path=auth;
create extension "uuid-ossp" schema extensions; create extension pgcrypto schema extensions;
grant usage on schema extensions, auth, public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
