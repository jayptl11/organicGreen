alter table public.products add column if not exists featured_rank smallint
  check (featured_rank between 1 and 999);
