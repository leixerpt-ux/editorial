create table if not exists public.libros (
  id uuid primary key default gen_random_uuid(),
  propietario uuid not null default auth.uid(),
  titulo text not null,
  datos jsonb not null default '{}',
  creado timestamptz not null default now()
);
alter table public.libros enable row level security;
drop policy if exists "solo mis libros" on public.libros;
create policy "solo mis libros" on public.libros for all to authenticated
  using (propietario = auth.uid()) with check (propietario = auth.uid());
grant select, insert, update, delete on public.libros to authenticated;
insert into storage.buckets (id, name, public) values ('libros','libros',false)
  on conflict (id) do nothing;
create or replace function public.estado_editorial() returns json
language sql security definer set search_path = '' as $$
  select json_build_object(
    'tabla', to_regclass('public.libros') is not null,
    'almacen', exists(select 1 from storage.buckets where id = 'libros'));
$$;
grant execute on function public.estado_editorial() to anon, authenticated;

-- Permisos de archivos: cada usuario solo su carpeta
drop policy if exists "mis archivos de libros" on storage.objects;
create policy "mis archivos de libros" on storage.objects for all to authenticated
  using (bucket_id = 'libros' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'libros' and (storage.foldername(name))[1] = auth.uid()::text);

-- Créditos: el usuario solo puede leer; solo el servidor cobra
create table if not exists public.credit_balances (
  usuario uuid primary key, saldo int not null default 100 check (saldo >= 0));
create table if not exists public.credit_transactions (
  id uuid primary key, usuario uuid not null, tipo text not null, costo int not null,
  estado text not null default 'cobrado', creado timestamptz not null default now());
alter table public.credit_balances enable row level security;
alter table public.credit_transactions enable row level security;
revoke all on public.credit_balances, public.credit_transactions from anon, authenticated;
grant select on public.credit_balances, public.credit_transactions to authenticated;
drop policy if exists "leo mi saldo" on public.credit_balances;
create policy "leo mi saldo" on public.credit_balances for select to authenticated using (usuario = auth.uid());
drop policy if exists "leo mis movimientos" on public.credit_transactions;
create policy "leo mis movimientos" on public.credit_transactions for select to authenticated using (usuario = auth.uid());

create or replace function public.cobrar(p_id uuid, p_usuario uuid, p_tipo text, p_costo int) returns json
language plpgsql security definer set search_path = '' as $$
declare s int;
begin
  insert into public.credit_balances (usuario) values (p_usuario) on conflict do nothing;
  select saldo into s from public.credit_balances where usuario = p_usuario for update;
  if exists (select 1 from public.credit_transactions where id = p_id) then
    return json_build_object('ok', false, 'motivo', 'duplicada', 'saldo', s); end if;
  if s < p_costo then return json_build_object('ok', false, 'motivo', 'sin_creditos', 'saldo', s); end if;
  update public.credit_balances set saldo = saldo - p_costo where usuario = p_usuario;
  insert into public.credit_transactions (id, usuario, tipo, costo) values (p_id, p_usuario, p_tipo, p_costo);
  return json_build_object('ok', true, 'saldo', s - p_costo);
end $$;
create or replace function public.reembolsar(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.credit_transactions;
begin
  update public.credit_transactions set estado = 'devuelto' where id = p_id and estado = 'cobrado' returning * into t;
  if found then update public.credit_balances set saldo = saldo + t.costo where usuario = t.usuario; end if;
end $$;
revoke all on function public.cobrar(uuid, uuid, text, int), public.reembolsar(uuid) from public, anon, authenticated;
grant execute on function public.cobrar(uuid, uuid, text, int), public.reembolsar(uuid) to service_role;
