-- Kem Cho database. Paste this whole file into Supabase → SQL Editor → Run, once.
--
-- Everything personal is encrypted on the phones before it gets here (AES-256-GCM with a key derived
-- from your PIN), so this database only stores scrambled text. On top of that, row-level security lets
-- exactly two accounts in: whoever proves they know the PIN while a seat ('dhruv' or 'sohini') is free.

create extension if not exists pgcrypto with schema extensions;

-- ---------- the vault: how to turn the PIN into the key, and how to prove you know it ----------

create table public.vault (
  id int primary key default 1 check (id = 1),
  salt text not null,            -- PBKDF2 salt (base64)
  iterations int not null,
  check_value text not null,     -- encrypted known text; lets a phone confirm the PIN offline
  proof_hash text not null,      -- sha256 of a PIN-derived proof; checked when someone takes a seat
  created_at timestamptz not null default now()
);

create table public.members (
  person text primary key check (person in ('dhruv', 'sohini')),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  claimed_at timestamptz not null default now()
);

create function public.my_person() returns text
language sql stable security definer set search_path = '' as $$
  select person from public.members where user_id = auth.uid()
$$;

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid())
$$;

-- What a freshly signed-in phone needs to know before it has a seat.
create function public.vault_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'vault', (select jsonb_build_object('salt', salt, 'iterations', iterations, 'check', check_value) from public.vault),
    'taken', coalesce((select jsonb_agg(person) from public.members), '[]'::jsonb),
    'me', (select person from public.members where user_id = auth.uid())
  )
$$;

-- First phone ever: stores the vault and takes its seat. Fails once a vault exists.
create function public.create_vault(p_salt text, p_iterations int, p_check text, p_proof text, p_person text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.vault (salt, iterations, check_value, proof_hash)
  values (p_salt, p_iterations, p_check, encode(extensions.digest(p_proof, 'sha256'), 'hex'));
  insert into public.members (person, user_id) values (p_person, auth.uid());
  return p_person;
exception when unique_violation then
  raise exception 'vault already exists';
end $$;

-- Second phone: takes the other seat by proving it knows the PIN.
create function public.claim_person(p_person text, p_proof text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.vault where proof_hash = encode(extensions.digest(p_proof, 'sha256'), 'hex')) then
    raise exception 'wrong PIN';
  end if;
  insert into public.members (person, user_id) values (p_person, auth.uid());
  return p_person;
exception when unique_violation then
  raise exception 'seat already taken';
end $$;

-- ---------- phrases: one encrypted row each ----------

create table public.phrases (
  id text primary key,
  enc text not null,                    -- base64(iv || ciphertext || tag) of the phrase as JSON
  version int not null default 1,       -- bumped on every write; writers retry on a mismatch
  deleted boolean not null default false,
  updated_by text,
  updated_at timestamptz not null default now()
);

create function public.touch_phrase() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := public.my_person();
  return new;
end $$;

create trigger phrases_touch before insert or update on public.phrases
for each row execute function public.touch_phrase();

-- ---------- devices: where to send each person's notifications ----------

create table public.devices (
  token text primary key,
  person text not null check (person in ('dhruv', 'sohini')),
  updated_at timestamptz not null default now()
);

-- ---------- access rules ----------

alter table public.vault enable row level security;
alter table public.members enable row level security;
alter table public.phrases enable row level security;
alter table public.devices enable row level security;

create policy "members read the vault" on public.vault for select to authenticated using (public.is_member());
create policy "members see who is in" on public.members for select to authenticated using (public.is_member());

create policy "members read phrases" on public.phrases for select to authenticated using (public.is_member());
create policy "members add phrases" on public.phrases for insert to authenticated with check (public.is_member());
create policy "members change phrases" on public.phrases for update to authenticated
  using (public.is_member()) with check (public.is_member());

create policy "members see devices" on public.devices for select to authenticated using (public.is_member());
create policy "register own device" on public.devices for insert to authenticated
  with check (person = public.my_person());
create policy "update own device" on public.devices for update to authenticated
  using (public.is_member()) with check (person = public.my_person());
create policy "remove own device" on public.devices for delete to authenticated using (person = public.my_person());

revoke all on function public.create_vault(text, int, text, text, text) from public, anon;
revoke all on function public.claim_person(text, text) from public, anon;
revoke all on function public.vault_status() from public, anon;
grant execute on function public.create_vault(text, int, text, text, text) to authenticated;
grant execute on function public.claim_person(text, text) to authenticated;
grant execute on function public.vault_status() to authenticated;

-- ---------- files: encrypted photos and voice notes ----------

insert into storage.buckets (id, name, public) values ('vault', 'vault', false)
on conflict (id) do nothing;

create policy "members read files" on storage.objects for select to authenticated
  using (bucket_id = 'vault' and public.is_member());
create policy "members add files" on storage.objects for insert to authenticated
  with check (bucket_id = 'vault' and public.is_member());
create policy "members replace files" on storage.objects for update to authenticated
  using (bucket_id = 'vault' and public.is_member());

-- ---------- live updates ----------

alter publication supabase_realtime add table public.phrases;
