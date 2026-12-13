-- =====================================================================
-- Gyana Education Service website: database setup
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- It is safe to run again: it only creates what is missing.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

create table if not exists public.sections (
  id bigint generated always as identity primary key,
  name text not null,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- One row per thing you sell or share: PDF notes, PYQ booklet, mock test, package, link.
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'notes'
    check (kind in ('notes','pyq','material','mock','bundle','link')),
  exams text[] not null default '{}',
  section_id bigint references public.sections on delete set null,
  description text not null default '',
  price int not null default 0 check (price >= 0),      -- in rupees; 0 = free
  mrp int,                                               -- optional "was" price
  badge text,                                            -- e.g. New, Bestseller
  file_path text,                                        -- PDF inside the 'materials' storage bucket
  file_name text,
  pages int,
  external_url text,                                     -- for kind = 'link'
  allow_download boolean not null default true,
  published boolean not null default false,
  featured boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Which items a package (kind = 'bundle') unlocks.
create table if not exists public.bundle_items (
  bundle_id uuid references public.items on delete cascade,
  item_id uuid references public.items on delete cascade,
  primary key (bundle_id, item_id)
);

-- Mock test questions are kept apart from the item, so only students with access can read them.
create table if not exists public.mocks (
  item_id uuid primary key references public.items on delete cascade,
  data jsonb not null,          -- { sections: [...], qs: [...] }
  exam jsonb not null,          -- { title, test, minutes, plus, minus }
  cbt_login text not null default 'GES2026',
  cbt_password text not null default 'ges2026',
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,          -- Razorpay order id
  user_id uuid not null references auth.users on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  amount int not null,          -- rupees
  status text not null default 'created',
  payment_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  amount int not null default 0,
  source text not null default 'razorpay',   -- razorpay | manual | free
  order_id text,
  payment_id text,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, item_id)
);

-- Recruitment news and notices for students.
create table if not exists public.updates (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'news'
    check (category in ('upcoming','ongoing','admit','result','news')),
  title text not null,
  body text not null default '',
  link text,
  last_date date,
  post_date date not null default current_date,
  pinned boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb
);

-- ---------- Access rules ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.user_has_access(p_user uuid, p_item uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.purchases p
    where p.user_id = p_user
      and (p.item_id = p_item
           or p.item_id in (select b.bundle_id from public.bundle_items b where b.item_id = p_item))
  );
$$;
revoke execute on function public.user_has_access(uuid, uuid) from public, anon, authenticated;

create or replace function public.has_access(p_item uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from public.items i where i.id = p_item and i.published and i.price = 0)
      or (auth.uid() is not null and public.user_has_access(auth.uid(), p_item));
$$;

create or replace function public.can_read_file(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from public.items i
                 where i.file_path = p_path and i.published and public.has_access(i.id));
$$;

-- New sign-up -> profile row (name and phone come from the sign-up form).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          coalesce(new.raw_user_meta_data->>'phone', ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists items_touch on public.items;
create trigger items_touch before update on public.items for each row execute function public.touch_updated_at();

-- ---------- Row level security ----------
alter table public.profiles     enable row level security;
alter table public.admins       enable row level security;
alter table public.sections     enable row level security;
alter table public.items        enable row level security;
alter table public.bundle_items enable row level security;
alter table public.mocks        enable row level security;
alter table public.orders       enable row level security;
alter table public.purchases    enable row level security;
alter table public.updates      enable row level security;
alter table public.settings     enable row level security;

do $$
declare t text;
begin
  -- drop old copies of our policies so this file can be run again
  for t in select format('drop policy if exists %I on %I.%I', policyname, schemaname, tablename)
           from pg_policies where schemaname = 'public' and policyname like 'ges_%'
  loop execute t; end loop;
end $$;

create policy ges_profiles_read   on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy ges_profiles_insert on public.profiles for insert with check (id = auth.uid());
create policy ges_profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

create policy ges_admins_read on public.admins for select using (user_id = auth.uid() or public.is_admin());

create policy ges_sections_read  on public.sections for select using (true);
create policy ges_sections_write on public.sections for all using (public.is_admin()) with check (public.is_admin());

create policy ges_items_read  on public.items for select using (published or public.is_admin());
create policy ges_items_write on public.items for all using (public.is_admin()) with check (public.is_admin());

create policy ges_bundle_read  on public.bundle_items for select using (true);
create policy ges_bundle_write on public.bundle_items for all using (public.is_admin()) with check (public.is_admin());

create policy ges_mocks_read  on public.mocks for select using (public.has_access(item_id));
create policy ges_mocks_write on public.mocks for all using (public.is_admin()) with check (public.is_admin());

create policy ges_orders_read on public.orders for select using (user_id = auth.uid() or public.is_admin());

create policy ges_purchases_read   on public.purchases for select using (user_id = auth.uid() or public.is_admin());
create policy ges_purchases_admin  on public.purchases for insert with check (public.is_admin());
create policy ges_purchases_delete on public.purchases for delete using (public.is_admin());

create policy ges_updates_read  on public.updates for select using (published or public.is_admin());
create policy ges_updates_write on public.updates for all using (public.is_admin()) with check (public.is_admin());

create policy ges_settings_read  on public.settings for select using (true);
create policy ges_settings_write on public.settings for all using (public.is_admin()) with check (public.is_admin());

-- ---------- File storage for PDFs (private) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materials', 'materials', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists ges_files_read   on storage.objects;
drop policy if exists ges_files_insert on storage.objects;
drop policy if exists ges_files_update on storage.objects;
drop policy if exists ges_files_delete on storage.objects;
create policy ges_files_read   on storage.objects for select using (bucket_id = 'materials' and public.can_read_file(name));
create policy ges_files_insert on storage.objects for insert with check (bucket_id = 'materials' and public.is_admin());
create policy ges_files_update on storage.objects for update using (bucket_id = 'materials' and public.is_admin());
create policy ges_files_delete on storage.objects for delete using (bucket_id = 'materials' and public.is_admin());

-- ---------- Starting content ----------
insert into public.sections (name, sort)
select * from (values ('Online Mock Tests', 1), ('PDF Notes & Booklets', 2), ('PYQs', 3), ('Packages', 4)) v(name, sort)
where not exists (select 1 from public.sections);

insert into public.settings (key, value) values
  ('site', jsonb_build_object(
     'hero_title', 'Prepare for Odisha government exams',
     'hero_text', 'Notes, PYQs and online CBT mock tests for OPSC, OSSC, OSSSC, SSB, OAVS and more.',
     'announcement', '',
     'phone', '9776188019',
     'whatsapp', '919776188019',
     'youtube', 'https://www.youtube.com/@GyanaEducationService',
     'telegram', 'https://t.me/gyanaeducationservice',
     'exams', jsonb_build_array('OPSC','OSSC','OSSSC','SSB','OSCSC','OAVS','UGC NET')))
on conflict (key) do nothing;

-- =====================================================================
-- LAST STEP (run separately, after you have created your own account
-- on the website): make yourself the admin. Put your own email below.
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'YOUR-EMAIL@example.com';
-- =====================================================================
