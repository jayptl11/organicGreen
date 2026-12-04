insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-videos', 'site-videos', true, 26214400, array['video/mp4']);

create policy "Administrators upload site videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'site-videos' and (select public.is_og_admin()));

create policy "Administrators find site videos" on storage.objects for select to authenticated
  using (bucket_id = 'site-videos' and (select public.is_og_admin()));
