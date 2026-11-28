-- Tales & Tidings: one-time Supabase setup.
-- Supabase dashboard -> SQL Editor -> New query -> paste this whole file -> Run.
-- Safe to run more than once.

create extension if not exists pgcrypto with schema extensions;

-- 1. Where published pages live ------------------------------------------------
create table if not exists public.pages (
  id         text primary key check (id ~ '^[A-Za-z0-9]{6,20}$'),
  data       jsonb not null check (pg_column_size(data) < 300000),
  edit_hash  text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Which account a page belongs to (empty for pages made without signing in).
alter table public.pages add column if not exists owner uuid references auth.users(id) on delete set null;
create index if not exists pages_owner_idx on public.pages (owner);
-- Publishing waits for the site owner: a new page is 'pending' (only its maker and the admin can see it) until the admin
-- makes it 'live'; 'off' takes it down again. Pages that existed before this was added stay live.
alter table public.pages add column if not exists status text not null default 'live' check (status in ('pending', 'live', 'off'));
alter table public.pages alter column status set default 'pending';
-- who asked to publish it (name and WhatsApp number they typed), and what the admin recorded
alter table public.pages add column if not exists contact_name  text check (length(contact_name) <= 80);
alter table public.pages add column if not exists contact_phone text check (length(contact_phone) <= 30);
alter table public.pages add column if not exists requested_at  timestamptz;
alter table public.pages add column if not exists live_at       timestamptz;
alter table public.pages add column if not exists paid_amount   numeric(10,2) check (paid_amount >= 0);
alter table public.pages add column if not exists paid_method   text check (length(paid_method) <= 40);
alter table public.pages add column if not exists admin_note    text check (length(admin_note) <= 500);
create index if not exists pages_status_idx on public.pages (status);

-- Nobody can read or write the table directly. All access goes through the functions below,
-- so nobody can list other people's pages, and only the maker (who holds the secret edit key) can change one.
alter table public.pages enable row level security;
revoke all on table public.pages from anon, authenticated;

-- What guests see: the page when it is live; otherwise only {"_status": "pending" | "off"}, so the link can say why it does not open.
create or replace function public.get_page(p_id text)
returns jsonb language sql security definer stable set search_path = public as $$
  select case when status = 'live' then data else jsonb_build_object('_status', status) end from public.pages where id = p_id;
$$;

-- The maker's own copy, whatever its status (proved by the secret edit key, or by owning it): { page, status }
create or replace function public.get_my_page(p_id text, p_key text)
returns jsonb language sql security definer stable set search_path = public, extensions as $$
  select jsonb_build_object('page', data, 'status', status) from public.pages
   where id = p_id and (edit_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex') or (owner is not null and owner = auth.uid()));
$$;

-- The maker asks the site owner to publish: leaves a name and a WhatsApp number on the page.
create or replace function public.request_publish(p_id text, p_key text, p_name text, p_phone text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(trim(coalesce(p_name, ''))) < 1 or length(p_name) > 80 then raise exception 'Please type your name.'; end if;
  if coalesce(p_phone, '') !~ '^[0-9+ ()-]{8,20}$' then raise exception 'Please type a phone number we can WhatsApp.'; end if;
  update public.pages set contact_name = trim(p_name), contact_phone = trim(p_phone), requested_at = now()
   where id = p_id and (edit_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex') or (owner is not null and owner = auth.uid()));
  return found;
end $$;

create or replace function public.create_page(p_id text, p_key text, p_data jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_id !~ '^[A-Za-z0-9]{6,20}$' then raise exception 'bad id'; end if;
  if length(coalesce(p_key, '')) < 16 then raise exception 'bad key'; end if;
  if pg_column_size(p_data) >= 300000 then raise exception 'page too large'; end if;
  insert into public.pages (id, data, edit_hash, owner, status) values (p_id, p_data, encode(digest(p_key, 'sha256'), 'hex'), auth.uid(), 'pending');
end $$;

create or replace function public.update_page(p_id text, p_key text, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if pg_column_size(p_data) >= 300000 then raise exception 'page too large'; end if;
  -- the maker can save with the secret edit key, or by being signed in to the account that owns the page
  update public.pages set data = p_data, updated_at = now()
   where id = p_id and (edit_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex')
                        or (owner is not null and owner = auth.uid()));
  return found;
end $$;

revoke all on function public.get_page(text), public.create_page(text, text, jsonb), public.update_page(text, text, jsonb),
  public.get_my_page(text, text), public.request_publish(text, text, text, text) from public;
grant execute on function public.get_page(text), public.create_page(text, text, jsonb), public.update_page(text, text, jsonb),
  public.get_my_page(text, text), public.request_publish(text, text, text, text) to anon, authenticated;

-- 1b. Accounts: the dashboard of pages that belong to the signed-in person --------
drop function if exists public.my_pages(); -- (it gained the status column)
create or replace function public.my_pages()
returns table (id text, data jsonb, created_at timestamptz, updated_at timestamptz, status text, requested_at timestamptz)
language sql security definer stable set search_path = public as $$
  select id, data, created_at, updated_at, status, requested_at from public.pages
   where auth.uid() is not null and owner = auth.uid()
   order by updated_at desc limit 200;
$$;

-- Move a page made on this device (proved by its secret edit key) into the signed-in account.
create or replace function public.claim_page(p_id text, p_key text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  update public.pages set owner = auth.uid()
   where id = p_id and owner is null and edit_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex');
  return found or exists (select 1 from public.pages where id = p_id and owner = auth.uid());
end $$;

create or replace function public.delete_my_page(p_id text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  delete from public.pages where id = p_id and owner = auth.uid();
  return found;
end $$;

revoke all on function public.my_pages(), public.claim_page(text, text), public.delete_my_page(text) from public, anon;
grant execute on function public.my_pages(), public.claim_page(text, text), public.delete_my_page(text) to authenticated;

-- 1c. Drafts: unfinished pages saved to the signed-in account ---------------------
create table if not exists public.drafts (
  id         text primary key check (id ~ '^[A-Za-z0-9]{6,20}$'),
  owner      uuid not null references auth.users(id) on delete cascade,
  data       jsonb not null check (pg_column_size(data) < 300000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists drafts_owner_idx on public.drafts (owner);
alter table public.drafts enable row level security;
revoke all on table public.drafts from anon, authenticated;

create or replace function public.save_draft(p_id text, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_id !~ '^[A-Za-z0-9]{6,20}$' then raise exception 'bad id'; end if;
  if pg_column_size(p_data) >= 300000 then raise exception 'draft too large'; end if;
  if not exists (select 1 from public.drafts where id = p_id)
     and (select count(*) from public.drafts where owner = auth.uid()) >= 50 then
    raise exception 'You have 50 drafts already. Delete a few from your dashboard first.';
  end if;
  insert into public.drafts (id, owner, data) values (p_id, auth.uid(), p_data)
  on conflict (id) do update set data = excluded.data, updated_at = now() where drafts.owner = auth.uid();
  return found;
end $$;

create or replace function public.get_draft(p_id text)
returns jsonb language sql security definer stable set search_path = public as $$
  select data from public.drafts where id = p_id and owner = auth.uid();
$$;

create or replace function public.my_drafts()
returns table (id text, data jsonb, created_at timestamptz, updated_at timestamptz)
language sql security definer stable set search_path = public as $$
  select id, data, created_at, updated_at from public.drafts
   where auth.uid() is not null and owner = auth.uid()
   order by updated_at desc;
$$;

create or replace function public.delete_draft(p_id text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from public.drafts where id = p_id and owner = auth.uid();
  return found;
end $$;

revoke all on function public.save_draft(text, jsonb), public.get_draft(text), public.my_drafts(), public.delete_draft(text) from public, anon;
grant execute on function public.save_draft(text, jsonb), public.get_draft(text), public.my_drafts(), public.delete_draft(text) to authenticated;

-- 2. Where photos and songs live ----------------------------------------------
-- Public bucket: anyone with a file's address can view it (that is how the pages show them).
-- Limits: 12 MB per file, pictures and audio only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 12582912,
        array['image/jpeg','image/png','image/webp','audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/wav','audio/x-wav'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "keepsake upload" on storage.objects;
create policy "keepsake upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'media');

-- Signed-in people can clean up the photos and songs they uploaded (used when they delete a page or draft).
-- Files uploaded without an account have no owner and can only be removed from the Supabase dashboard.
drop policy if exists "own media read" on storage.objects;
create policy "own media read" on storage.objects for select to authenticated using (bucket_id = 'media' and owner_id = (select auth.uid())::text);
drop policy if exists "own media delete" on storage.objects;
create policy "own media delete" on storage.objects for delete to authenticated using (bucket_id = 'media' and owner_id = (select auth.uid())::text);

-- Tell the API about the new tables and functions straight away.
notify pgrst, 'reload schema';
