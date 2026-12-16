begin;

do $$
begin
  if to_regclass('public.og_public_form_usage') is null or
     to_regclass('public.og_chat_sessions') is null or
     to_regclass('public.og_ai_connections') is null or
     to_regclass('public.og_ai_post_settings') is null then
    raise exception 'Apply pending Organic Green migrations in filename order before 20261217100000';
  end if;
end $$;

-- 1. Expand public form rate limiting to cover community comments, likes, and admin password reset.
alter table public.og_public_form_usage drop constraint if exists og_public_form_usage_form_check;
alter table public.og_public_form_usage add constraint og_public_form_usage_form_check
  check (form in ('consultation', 'partner-application', 'community-comment', 'community-like', 'admin-reset'));

create or replace function public.og_accept_public_form_v2(p_form text, p_visitor text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  slot timestamptz := to_timestamp(floor(extract(epoch from now()) / 600) * 600);
  max_attempts integer;
begin
  max_attempts := case p_form
    when 'consultation' then 8
    when 'partner-application' then 5
    when 'community-comment' then 10
    when 'community-like' then 40
    when 'admin-reset' then 5
  end;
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

revoke all on function public.og_accept_public_form_v2(text, text) from public, anon, authenticated;
grant execute on function public.og_accept_public_form_v2(text, text) to service_role;

-- 2. Prevent hidden or disabled partner enumeration via p_author in og_community_feed_v2.
create or replace function public.og_community_feed_v2(p_slug text, p_topic text, p_author uuid, p_offset integer, p_limit integer)
returns table (id uuid, slug text, author_name text, author_id uuid, content jsonb, published_at timestamptz, pinned boolean, likes integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.slug, coalesce(a.display_name, 'Organic Green'),
    case when a.status = 'active' and not a.profile_hidden then a.user_id end,
    p.approved, p.published_at, p.pinned,
    (select count(*)::integer from public.community_likes l where l.post_id = p.id)
  from public.community_posts p left join public.community_partners a on a.user_id = p.author_id
  where p.approved is not null and not p.hidden and p.review_state <> 'deleted'
    and (p_slug is null or p.slug = p_slug)
    and (p_topic is null or p.approved->>'topic' = p_topic)
    and (p_author is null or (p.author_id = p_author and a.status = 'active' and not a.profile_hidden))
  order by p.pinned desc, p.published_at desc, p.id
  limit greatest(1, least(coalesce(p_limit, 8), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

-- 3. Allow updating account_id/base_url and deleting unused AI connections cleanly.
grant delete on public.og_ai_connections to service_role;

create or replace function public.og_ai_update_connection_v2(
  p_id uuid, p_revision integer, p_label text, p_encrypted text, p_account_id text, p_base_url text, p_actor uuid
)
returns boolean language plpgsql set search_path = '' as $$
declare
  next_base text;
begin
  update public.og_ai_connections
    set label = p_label,
        encrypted_key = coalesce(p_encrypted, encrypted_key),
        account_id = case when provider = 'cloudflare' then coalesce(nullif(p_account_id, ''), account_id) else '' end,
        base_url = case when provider = 'compatible' then coalesce(nullif(p_base_url, ''), base_url) else '' end,
        revision = revision + 1
    where id = p_id and revision = p_revision
    returning base_url into next_base;
  if not found then return false; end if;
  update public.og_ai_settings
    set encrypted_key = coalesce(p_encrypted, encrypted_key),
        base_url = case when provider = 'compatible' then next_base else base_url end,
        revision = revision + 1,
        updated_at = now(),
        updated_by = p_actor
    where singleton and connection_id = p_id
      and (p_encrypted is not null or (provider = 'compatible' and base_url is distinct from next_base));
  return true;
end $$;

revoke all on function public.og_ai_update_connection_v2(uuid, integer, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.og_ai_update_connection_v2(uuid, integer, text, text, text, text, uuid) to service_role;

create or replace function public.og_ai_delete_connection(p_id uuid)
returns text language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.og_ai_settings where singleton and connection_id = p_id)
    or exists (select 1 from public.og_ai_post_settings where singleton and (writer_id = p_id or image_id = p_id)) then
    return 'in_use';
  end if;
  delete from public.og_ai_connections where id = p_id;
  return case when found then 'deleted' else 'missing' end;
end $$;

revoke all on function public.og_ai_delete_connection(uuid) from public, anon, authenticated;
grant execute on function public.og_ai_delete_connection(uuid) to service_role;

-- 4. Indexes for paginated admin leads queries.
create index if not exists leads_created_idx on public.leads (created_at desc);
create index if not exists leads_status_created_idx on public.leads (status, created_at desc);

commit;
