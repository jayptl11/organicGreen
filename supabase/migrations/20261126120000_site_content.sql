create table public.site_content (
  section text primary key check (section in (
    'about-hero', 'about-story', 'about-cta', 'home-hero', 'home-intro', 'home-journey', 'home-cta', 'contact-hero', 'contact-details'
  )),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  revision integer not null default 1 check (revision > 0)
);

alter table public.site_content enable row level security;
revoke all on public.site_content from anon, authenticated;
grant select on public.site_content to anon, authenticated;
grant insert, update on public.site_content to authenticated;

create policy "Read published site content" on public.site_content for select to anon, authenticated using (true);
create policy "Administrators add site content" on public.site_content for insert to authenticated with check ((select public.is_og_admin()));
create policy "Administrators edit site content" on public.site_content for update to authenticated
  using ((select public.is_og_admin())) with check ((select public.is_og_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-images', 'site-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Administrators upload site images" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-images' and (select public.is_og_admin()));
create policy "Administrators find site images" on storage.objects for select to authenticated
  using (bucket_id = 'site-images' and (select public.is_og_admin()));
create policy "Administrators remove site images" on storage.objects for delete to authenticated
  using (bucket_id = 'site-images' and (select public.is_og_admin()));
