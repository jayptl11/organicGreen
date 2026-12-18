begin;

do $$
begin
  if to_regclass('public.og_public_form_usage') is null or
     to_regclass('public.community_posts') is null or
     to_regclass('public.website_articles') is null then
    raise exception 'Apply pending Organic Green migrations in filename order before 20261218100000';
  end if;
end $$;

-- 1. Expand public form rate limiting to cover partner password reset requests.
alter table public.og_public_form_usage drop constraint if exists og_public_form_usage_form_check;
alter table public.og_public_form_usage add constraint og_public_form_usage_form_check
  check (form in ('consultation', 'partner-application', 'community-comment', 'community-like', 'admin-reset', 'partner-reset'));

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
    when 'partner-reset' then 5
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

-- 2. Expose public author_avatar and approved comment count on community feed.
create or replace function public.og_community_feed_v3(p_slug text, p_topic text, p_author uuid, p_offset integer, p_limit integer)
returns table (
  id uuid, slug text, author_name text, author_id uuid, author_avatar text,
  content jsonb, published_at timestamptz, pinned boolean, likes integer, comments integer
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.slug, coalesce(a.display_name, 'Organic Green'),
    case when a.status = 'active' and not a.profile_hidden then a.user_id end,
    case when a.status = 'active' and not a.profile_hidden then a.avatar_file end,
    p.approved, p.published_at, p.pinned,
    (select count(*)::integer from public.community_likes l where l.post_id = p.id),
    (select count(*)::integer from public.community_comments c where c.post_id = p.id and c.status = 'approved')
  from public.community_posts p left join public.community_partners a on a.user_id = p.author_id
  where p.approved is not null and not p.hidden and p.review_state <> 'deleted'
    and (p_slug is null or p.slug = p_slug)
    and (p_topic is null or p.approved->>'topic' = p_topic)
    and (p_author is null or (p.author_id = p_author and a.status = 'active' and not a.profile_hidden))
  order by p.pinned desc, p.published_at desc, p.id
  limit greatest(1, least(coalesce(p_limit, 8), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

revoke all on function public.og_community_feed_v3(text, text, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.og_community_feed_v3(text, text, uuid, integer, integer) to anon, authenticated, service_role;

-- 3. Moderation keeps approval separate from restoring visibility.
create or replace function public.og_moderate_post(p_id uuid, p_admin uuid, p_revision integer, p_decision text, p_reason text)
returns void language plpgsql set search_path = ''
as $$
declare item public.community_posts;
begin
  if not exists (select 1 from public.admins where user_id = p_admin) then raise exception 'ADMIN_REQUIRED'; end if;
  if p_decision = 'pin' then perform pg_advisory_xact_lock(hashtext('og-community-pin')); end if;
  select * into item from public.community_posts
    where id = p_id and revision = p_revision and review_state <> 'deleted' for update;
  if not found then raise exception 'POST_CHANGED'; end if;

  case p_decision
    when 'approve' then
      if item.review_state <> 'pending' or item.pending is null then raise exception 'POST_CHANGED'; end if;
      item.approved := item.pending;
      item.pending := null;
      item.review_state := 'approved';
      item.review_reason := null;
      item.published_at := coalesce(item.published_at, now());
    when 'return' then
      if item.review_state <> 'pending' or coalesce(char_length(trim(p_reason)), 0) not between 1 and 500
        then raise exception 'POST_CHANGED'; end if;
      item.review_state := 'changes';
      item.review_reason := trim(p_reason);
    when 'pin' then
      if item.approved is null or item.hidden then raise exception 'POST_CHANGED'; end if;
      update public.community_posts set pinned = false, revision = revision + 1 where pinned and id <> p_id;
      item.pinned := true;
    when 'unpin' then item.pinned := false;
    when 'hide' then
      if item.approved is null then raise exception 'POST_CHANGED'; end if;
      item.hidden := true;
      item.pinned := false;
    when 'restore' then
      if item.approved is null then raise exception 'POST_CHANGED'; end if;
      item.hidden := false;
    when 'delete' then
      item.review_state := 'deleted';
      item.hidden := true;
      item.pinned := false;
      item.pending := null;
    else raise exception 'INVALID_DECISION';
  end case;
  update public.community_posts set approved = item.approved, pending = item.pending,
    review_state = item.review_state, review_reason = item.review_reason, published_at = item.published_at,
    pinned = item.pinned, hidden = item.hidden, revision = item.revision + 1, updated_at = now(),
    reviewed_at = now(), reviewed_by = p_admin where id = p_id;
end
$$;

-- 4. Allow active partners to delete or withdraw their own posts safely.
create or replace function public.og_partner_delete_post(p_id uuid, p_author uuid, p_revision integer)
returns boolean language plpgsql set search_path = ''
as $$
begin
  perform 1 from public.community_partners where user_id = p_author and status = 'active' for share;
  if not found then raise exception 'PARTNER_INACTIVE'; end if;
  update public.community_posts
    set review_state = 'deleted',
        hidden = true,
        pinned = false,
        pending = null,
        revision = revision + 1,
        updated_at = now()
    where id = p_id and author_id = p_author and revision = p_revision and review_state <> 'deleted';
  return found;
end
$$;

revoke all on function public.og_partner_delete_post(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.og_partner_delete_post(uuid, uuid, integer) to service_role;

-- 5. Internal sales notes on consultation leads.
alter table public.leads add column if not exists notes text not null default '';
grant update (notes) on public.leads to authenticated;

-- 6. Allow administrators to delete draft or hidden website articles.
grant delete on public.website_articles to authenticated, service_role;
drop policy if exists "Administrators delete non-published website articles" on public.website_articles;
create policy "Administrators delete non-published website articles" on public.website_articles
  for delete to authenticated using ((select public.is_og_admin()) and status <> 'published');

commit;
