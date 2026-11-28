-- Tales & Blooms: the admin page (admin/). Run once, after setup.sql.
-- Supabase dashboard -> SQL Editor -> New query -> paste this whole file -> Run. Safe to run more than once.
-- Then make yourself an admin (see SETUP.md, "The admin page").

-- 1. Who is an admin ------------------------------------------------------------
create table if not exists public.admins (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 2. Site content the admin edits (the bouquet shop lives under the key 'blooms') ----------
-- Everyone can read it (the shop page shows it); only admins can change it.
create table if not exists public.site_content (
  key        text primary key check (key ~ '^[a-z0-9-]{1,40}$'),
  data       jsonb not null check (pg_column_size(data) < 500000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.site_content enable row level security;
revoke all on table public.site_content from anon, authenticated;

create or replace function public.get_content(p_key text)
returns jsonb language sql security definer stable set search_path = public as $$
  select data from public.site_content where key = p_key;
$$;

create or replace function public.admin_save_content(p_key text, p_data jsonb)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  if p_key !~ '^[a-z0-9-]{1,40}$' then raise exception 'bad key'; end if;
  if pg_column_size(p_data) >= 500000 then raise exception 'Too much to save at once.'; end if;
  insert into public.site_content (key, data, updated_at, updated_by) values (p_key, p_data, t, auth.uid())
  on conflict (key) do update set data = excluded.data, updated_at = t, updated_by = auth.uid();
  return t;
end $$;

-- Remove saved content, so the page goes back to the built-in file (blooms/shop-data.js).
create or replace function public.admin_reset_content(p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  delete from public.site_content where key = p_key;
  return found;
end $$;

-- When the content was last saved, and by whom (shown on the admin page).
create or replace function public.admin_content_info(p_key text)
returns table (updated_at timestamptz, updated_by_email text)
language sql security definer stable set search_path = public as $$
  select c.updated_at, u.email::text from public.site_content c left join auth.users u on u.id = c.updated_by
   where c.key = p_key and public.is_admin();
$$;

-- 3. Invitation pages, for the admin ------------------------------------------------
create or replace function public.admin_stats()
returns jsonb language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  return jsonb_build_object(
    'pages',       (select count(*) from public.pages),
    'pages_30d',   (select count(*) from public.pages where created_at > now() - interval '30 days'),
    'drafts',      (select count(*) from public.drafts),
    'accounts',    (select count(*) from auth.users),
    'accounts_30d',(select count(*) from auth.users where created_at > now() - interval '30 days'),
    'waiting',     (select count(*) from public.pages where status = 'pending'),
    'asked',       (select count(*) from public.pages where status = 'pending' and requested_at is not null),
    'live',        (select count(*) from public.pages where status = 'live'),
    'paid_total',  (select coalesce(sum(paid_amount), 0) from public.pages),
    'paid_30d',    (select coalesce(sum(paid_amount), 0) from public.pages where live_at > now() - interval '30 days'));
end $$;

-- Every page, newest first. p_search matches the page id, the owner's email, the contact's name or number, or any text in the page.
-- p_status: '' (all), 'asked' (waiting, and the maker has asked to publish), 'draft' (waiting, not asked yet), 'pending', 'live' or 'off'.
drop function if exists public.admin_pages(text, int, int); -- (it gained the publishing columns)
create or replace function public.admin_pages(p_search text default '', p_limit int default 30, p_offset int default 0, p_status text default '')
returns table (id text, data jsonb, owner_email text, created_at timestamptz, updated_at timestamptz, total bigint,
               status text, contact_name text, contact_phone text, requested_at timestamptz, live_at timestamptz,
               paid_amount numeric, paid_method text, admin_note text)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  return query
    select p.id, p.data, u.email::text, p.created_at, p.updated_at, count(*) over (),
           p.status, p.contact_name, p.contact_phone, p.requested_at, p.live_at, p.paid_amount, p.paid_method, p.admin_note
      from public.pages p left join auth.users u on u.id = p.owner
     where (coalesce(p_status, '') = '' or (p_status = 'asked' and p.status = 'pending' and p.requested_at is not null)
            or (p_status = 'draft' and p.status = 'pending' and p.requested_at is null) or p.status = p_status)
       and (coalesce(p_search, '') = ''
        or p.id ilike '%' || p_search || '%'
        or u.email ilike '%' || p_search || '%'
        or p.contact_name ilike '%' || p_search || '%'
        or p.contact_phone ilike '%' || p_search || '%'
        or p.data::text ilike '%' || p_search || '%')
     order by case when p.status = 'pending' and p.requested_at is not null then 0 else 1 end, coalesce(p.requested_at, p.updated_at) desc
     limit least(greatest(coalesce(p_limit, 30), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Make a page live, put it back to waiting, or take it offline; and record the payment (any amount, 0 for free) and a note.
create or replace function public.admin_set_page(p_id text, p_status text, p_amount numeric default null, p_method text default null, p_note text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  if p_status not in ('pending', 'live', 'off') then raise exception 'bad status'; end if;
  update public.pages set status = p_status,
         live_at = case when p_status = 'live' then coalesce(live_at, now()) else live_at end,
         paid_amount = p_amount, paid_method = nullif(trim(coalesce(p_method, '')), ''), admin_note = nullif(trim(coalesce(p_note, '')), '')
   where id = p_id;
  return found;
end $$;

-- Any page, whatever its status, for the admin's preview: { page, status }
create or replace function public.admin_get_page(p_id text)
returns jsonb language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  return (select jsonb_build_object('page', data, 'status', status) from public.pages where id = p_id);
end $$;

-- The admin edits a customer's page (from the editor, opened from the admin page). Its status does not change.
create or replace function public.admin_update_page(p_id text, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  if pg_column_size(p_data) >= 300000 then raise exception 'page too large'; end if;
  update public.pages set data = p_data, updated_at = now() where id = p_id;
  return found;
end $$;

-- A new private edit link for a customer who lost theirs: the page gets a new secret key (made in the admin's browser)
-- and the old link stops working.
create or replace function public.admin_set_edit_key(p_id text, p_key text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  if length(coalesce(p_key, '')) < 16 then raise exception 'bad key'; end if;
  update public.pages set edit_hash = encode(digest(p_key, 'sha256'), 'hex') where id = p_id;
  return found;
end $$;

-- Deleting removes the page row for good (there is no bin and no copy kept); the admin page then removes its photos and songs.
create or replace function public.admin_delete_page(p_id text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins can do this.'; end if;
  delete from public.pages where id = p_id;
  return found;
end $$;

revoke all on function public.get_content(text) from public;
grant execute on function public.get_content(text) to anon, authenticated;
revoke all on function public.admin_save_content(text, jsonb), public.admin_reset_content(text), public.admin_content_info(text),
  public.admin_stats(), public.admin_pages(text, int, int, text), public.admin_delete_page(text),
  public.admin_set_page(text, text, numeric, text, text), public.admin_get_page(text),
  public.admin_update_page(text, jsonb), public.admin_set_edit_key(text, text) from public, anon;
grant execute on function public.admin_save_content(text, jsonb), public.admin_reset_content(text), public.admin_content_info(text),
  public.admin_stats(), public.admin_pages(text, int, int, text), public.admin_delete_page(text),
  public.admin_set_page(text, text, numeric, text, text), public.admin_get_page(text),
  public.admin_update_page(text, jsonb), public.admin_set_edit_key(text, text) to authenticated;

-- 4. Photos: admins can list and remove any file (to clean up a deleted page's photos and songs) ----
-- Uploading bouquet photos uses the normal upload rule from setup.sql (they go in media/blooms/).
drop policy if exists "admin media read" on storage.objects;
create policy "admin media read" on storage.objects for select to authenticated using (bucket_id = 'media' and public.is_admin());
drop policy if exists "admin media delete" on storage.objects;
create policy "admin media delete" on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- 5. Reel videos for the shop's Instagram strip -----------------------------------------
-- Their own public folder ('shop'): everyone can watch, only admins can upload, change or remove.
-- Up to 50 MB per file (the most Supabase's free plan allows), videos and pictures only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop', 'shop', true, 52428800, array['video/mp4','video/quicktime','video/webm','image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "shop admin upload" on storage.objects;
create policy "shop admin upload" on storage.objects for insert to authenticated with check (bucket_id = 'shop' and public.is_admin());
drop policy if exists "shop admin change" on storage.objects;
create policy "shop admin change" on storage.objects for update to authenticated using (bucket_id = 'shop' and public.is_admin()) with check (bucket_id = 'shop' and public.is_admin());
drop policy if exists "shop admin delete" on storage.objects;
create policy "shop admin delete" on storage.objects for delete to authenticated using (bucket_id = 'shop' and public.is_admin());

notify pgrst, 'reload schema';
