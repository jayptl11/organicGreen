create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create function public.is_og_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins where user_id = (select auth.uid())
  );
$$;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9 +_.-]{0,39}$'),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name text not null check (char_length(name) between 1 and 160),
  category text not null check (category in ('thuc-an', 'thu-y', 'cong-nghe')),
  animal text check (animal in ('heo', 'ga', 'ngan-vit', 'trau-bo', 'khac')),
  stage text check (
    stage is null or (animal is not null and char_length(stage) <= 80)
  ),
  group_name text check (char_length(group_name) <= 80),
  summary text check (char_length(summary) <= 600),
  details text check (char_length(details) <= 8000),
  image_url text,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  updated_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique,
  name text not null check (char_length(name) between 1 and 80),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  product_id uuid references public.products (id) on delete set null,
  product_label text check (char_length(product_label) <= 220),
  message text check (char_length(message) <= 1000),
  status text not null default 'new' check (status in ('new', 'contacted', 'won', 'lost')),
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
alter table public.products enable row level security;
alter table public.leads enable row level security;

revoke all on public.admins, public.products, public.leads from anon, authenticated;
revoke all on function public.is_og_admin() from public, anon;
grant execute on function public.is_og_admin() to authenticated;
grant select on public.products to anon, authenticated;
grant insert, update on public.products to authenticated;
grant select on public.leads to authenticated;
grant update (status) on public.leads to authenticated;
grant insert on public.leads to service_role;

create policy "Read published products" on public.products
  for select to anon, authenticated using (status = 'published');
create policy "Administrators read all products" on public.products
  for select to authenticated using ((select public.is_og_admin()));
create policy "Administrators add products" on public.products
  for insert to authenticated with check ((select public.is_og_admin()));
create policy "Administrators edit products" on public.products
  for update to authenticated
  using ((select public.is_og_admin())) with check ((select public.is_og_admin()));
create policy "Administrators read leads" on public.leads
  for select to authenticated using ((select public.is_og_admin()));
create policy "Administrators change lead status" on public.leads
  for update to authenticated
  using ((select public.is_og_admin())) with check ((select public.is_og_admin()));

create function public.import_og_products(p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  row_count integer;
begin
  if not (select public.is_og_admin()) then
    raise insufficient_privilege using message = 'Administrator required';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 500 then
    raise exception 'Expected 1–500 products';
  end if;
  insert into public.products as current_product (code, slug, name, category, animal, stage, group_name, summary, details)
  select code, slug, name, category, animal, stage, group_name, summary, details
  from jsonb_to_recordset(p_rows) as items(
    code text, slug text, name text, category text, animal text, stage text, group_name text, summary text, details text
  )
  on conflict (code) do update set
    name = excluded.name,
    category = excluded.category,
    animal = coalesce(excluded.animal, current_product.animal),
    stage = case when excluded.animal is not null and excluded.animal is distinct from current_product.animal
      then excluded.stage else coalesce(excluded.stage, current_product.stage) end,
    group_name = coalesce(excluded.group_name, current_product.group_name),
    summary = coalesce(excluded.summary, current_product.summary),
    details = coalesce(excluded.details, current_product.details),
    updated_at = now();
  get diagnostics row_count = row_count;
  return row_count;
end;
$$;

revoke all on function public.import_og_products(jsonb) from public, anon;
grant execute on function public.import_og_products(jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Administrators upload product images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.is_og_admin()));
create policy "Administrators find product images" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-images' and (select public.is_og_admin()));
create policy "Administrators remove product images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and (select public.is_og_admin()));
