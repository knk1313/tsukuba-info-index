create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

alter function public.is_public_entity(uuid) set schema private;

revoke execute on function private.is_public_entity(uuid) from public;
grant execute on function private.is_public_entity(uuid) to anon, authenticated, service_role;
