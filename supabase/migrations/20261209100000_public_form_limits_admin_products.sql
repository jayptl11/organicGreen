create function public.og_admin_product_page(p_category text, p_status text, p_term text, p_offset integer, p_limit integer)
returns table (id uuid, code text, name text, category text, status text, updated_at timestamptz, deleted_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.code, p.name, p.category, p.status, p.updated_at, p.deleted_at
  from public.products p
  where (select public.is_og_admin()) and p.deleted_at is null
    and (p_category is null or p.category = p_category)
    and (p_status is null or p.status = p_status)
    and (coalesce(p_term, '') = '' or strpos(
      replace(regexp_replace(normalize(lower(p.name || ' ' || p.code), NFD), U&'[\0300-\036F]', '', 'g'), 'đ', 'd'), left(p_term, 160)
    ) > 0)
  order by p.code
  limit greatest(1, least(coalesce(p_limit, 26), 51)) offset greatest(0, least(coalesce(p_offset, 0), 250000))
$$;

revoke all on function public.og_admin_product_page(text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.og_admin_product_page(text, text, text, integer, integer) to authenticated;

create table public.og_public_form_usage (
  form text not null check (form in ('consultation', 'partner-application')),
  visitor text not null check (visitor ~ '^[a-f0-9]{64}$'),
  window_start timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key (form, visitor, window_start)
);

alter table public.og_public_form_usage enable row level security;
revoke all on public.og_public_form_usage from public, anon, authenticated;
create index og_public_form_usage_window on public.og_public_form_usage (window_start);

create function public.og_accept_public_form(p_form text, p_visitor text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  slot timestamptz := to_timestamp(floor(extract(epoch from now()) / 600) * 600);
  max_attempts integer;
begin
  max_attempts := case p_form when 'consultation' then 8 when 'partner-application' then 5 end;
  if max_attempts is null or p_visitor is null or p_visitor !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  insert into public.og_public_form_usage as usage (form, visitor, window_start, attempts)
    values (p_form, p_visitor, slot, 1)
    on conflict (form, visitor, window_start) do update set attempts = usage.attempts + 1
    where usage.attempts < max_attempts;
  return found;
end
$$;

revoke all on function public.og_accept_public_form(text, text) from public, anon, authenticated;
grant execute on function public.og_accept_public_form(text, text) to service_role;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    execute $sql$select cron.schedule('og-public-form-usage-cleanup', '17 2 * * *',
      $job$delete from public.og_public_form_usage where window_start < now() - interval '1 day'$job$)$sql$;
  end if;
end
$$;
