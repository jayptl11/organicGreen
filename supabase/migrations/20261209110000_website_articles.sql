create table public.website_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,159}$'),
  category text not null check (category in ('thong-tin-thi-truong', 'kien-thuc', 'tuyen-dung')),
  title text not null check (char_length(btrim(title)) between 1 and 240),
  excerpt text not null default '' check (char_length(excerpt) <= 600),
  image text check (char_length(image) <= 255),
  body text not null default '' check (char_length(body) <= 120000),
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  legacy boolean not null default false,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  revision integer not null default 1 check (revision >= 1),
  check (status <> 'published' or (published_at is not null and char_length(btrim(body)) > 0))
);

create index website_articles_public_list on public.website_articles (category, published_at desc, id)
  where status = 'published';
create index website_articles_admin_list on public.website_articles (updated_at desc, id);

alter table public.website_articles enable row level security;
revoke all on public.website_articles from public, anon, authenticated;
grant select on public.website_articles to anon, authenticated;
grant insert, update on public.website_articles to authenticated;
grant select, insert, update on public.website_articles to service_role;

create policy "Read published website articles" on public.website_articles
  for select to anon, authenticated using (status = 'published');
create policy "Administrators read all website articles" on public.website_articles
  for select to authenticated using ((select public.is_og_admin()));
create policy "Administrators create website articles" on public.website_articles
  for insert to authenticated with check ((select public.is_og_admin()));
create policy "Administrators update website articles" on public.website_articles
  for update to authenticated using ((select public.is_og_admin())) with check ((select public.is_og_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('website-article-images', 'website-article-images', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Administrators upload website article images" on storage.objects
  for insert to authenticated with check (bucket_id = 'website-article-images' and (select public.is_og_admin()));
create policy "Administrators view website article images" on storage.objects
  for select to authenticated using (bucket_id = 'website-article-images' and (select public.is_og_admin()));
