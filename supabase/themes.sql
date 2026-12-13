-- Jalankan di Supabase SQL Editor. Ganti GANTI_PASSWORD_ANDA sebelum menjalankan.

create table if not exists public.themes (
  id text primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_settings (
  id int primary key check (id = 1),
  pin_hash text not null
);

alter table public.themes enable row level security;
alter table public.admin_settings enable row level security;

drop policy if exists "Tema dapat dibaca publik" on public.themes;
create policy "Tema dapat dibaca publik" on public.themes
  for select to anon using (true);

-- Tidak ada policy tulis: perubahan hanya lewat fungsi di bawah yang memeriksa password.
grant select on public.themes to anon;
revoke all on public.admin_settings from anon, authenticated;
revoke insert, update, delete on public.themes from anon, authenticated;

insert into public.admin_settings (id, pin_hash)
values (1, extensions.crypt('GANTI_PASSWORD_ANDA', extensions.gen_salt('bf')))
on conflict (id) do update set pin_hash = excluded.pin_hash;

create or replace function public.admin_pin_ok(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  ok boolean;
begin
  select pin_hash = crypt(coalesce(p_pin, ''), pin_hash)
    into ok from public.admin_settings where id = 1;
  if not coalesce(ok, false) then
    perform pg_sleep(1.5);
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.admin_check_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.admin_pin_ok(p_pin) then
    raise exception 'Password admin salah';
  end if;
end;
$$;

create or replace function public.admin_save_theme(p_pin text, p_theme jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.admin_pin_ok(p_pin) then
    raise exception 'Password admin salah';
  end if;
  insert into public.themes (id, data)
  values (p_theme->>'id', p_theme)
  on conflict (id) do update set data = excluded.data;
end;
$$;

create or replace function public.admin_delete_theme(p_pin text, p_id text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.admin_pin_ok(p_pin) then
    raise exception 'Password admin salah';
  end if;
  delete from public.themes where id = p_id;
end;
$$;

revoke all on function public.admin_pin_ok(text) from public, anon, authenticated;
revoke all on function public.admin_check_pin(text) from public;
revoke all on function public.admin_save_theme(text, jsonb) from public;
revoke all on function public.admin_delete_theme(text, text) from public;
grant execute on function public.admin_check_pin(text) to anon;
grant execute on function public.admin_save_theme(text, jsonb) to anon;
grant execute on function public.admin_delete_theme(text, text) to anon;
