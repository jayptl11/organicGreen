alter table public.products add column deleted_at timestamptz;

alter policy "Read published products" on public.products
  using (status = 'published' and deleted_at is null);
