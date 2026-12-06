insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'og-ai-document-uploads', 'og-ai-document-uploads', false, 4999999,
  array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
