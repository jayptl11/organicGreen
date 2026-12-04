create table public.community_partners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(email) and char_length(email) <= 254),
  display_name text not null check (char_length(display_name) between 1 and 80),
  status text not null default 'invited' check (status in ('invited', 'active', 'disabled')),
  created_at timestamptz not null default now()
);

create table public.community_posts (
  id uuid primary key,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  author_id uuid not null references public.community_partners (user_id),
  approved jsonb,
  pending jsonb,
  review_state text not null default 'pending' check (review_state in ('pending', 'changes', 'approved', 'deleted')),
  review_reason text,
  revision integer not null default 1,
  hidden boolean not null default false,
  pinned boolean not null default false,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  check (not pinned or (approved is not null and not hidden and review_state <> 'deleted'))
);

create unique index community_one_pinned on public.community_posts (pinned) where pinned;
create index community_public_feed on public.community_posts (pinned desc, published_at desc, id)
  where approved is not null and not hidden and review_state <> 'deleted';
create index community_posts_by_author on public.community_posts (author_id, updated_at desc);

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id),
  guest_key text not null,
  display_name text not null check (char_length(display_name) between 1 and 60),
  body text not null check (char_length(body) between 1 and 800),
  status text not null default 'pending' check (status in ('pending', 'approved', 'hidden', 'deleted')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid
);

create index community_comments_by_post on public.community_comments (post_id, status, created_at, id);
create index community_comment_rate on public.community_comments (guest_key, created_at desc);

create table public.community_likes (
  post_id uuid not null references public.community_posts (id),
  guest_key text not null,
  primary key (post_id, guest_key)
);

alter table public.community_partners enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_likes enable row level security;

revoke all on public.community_partners, public.community_posts, public.community_comments, public.community_likes from public, anon, authenticated;
grant select on public.community_partners, public.community_posts, public.community_comments to authenticated;
grant select on public.admins to service_role;
grant all on public.community_partners, public.community_posts, public.community_comments, public.community_likes to service_role;

create policy "Read own account or administer partners" on public.community_partners for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_og_admin()));
create policy "Active partner reads own posts" on public.community_posts for select to authenticated
  using (
    author_id = (select auth.uid()) and exists (
      select 1 from public.community_partners where user_id = (select auth.uid()) and status = 'active'
    )
  );
create policy "Administrators read all community posts" on public.community_posts for select to authenticated
  using ((select public.is_og_admin()));
create policy "Administrators read community comments" on public.community_comments for select to authenticated
  using ((select public.is_og_admin()));

-- Approved content is returned as a separate projection so pending edits are never exposed.
create function public.og_community_feed(p_slug text, p_topic text, p_offset integer, p_limit integer)
returns table (id uuid, slug text, author_name text, content jsonb, published_at timestamptz, pinned boolean, likes integer)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.slug, a.display_name, p.approved, p.published_at, p.pinned,
    (select count(*)::integer from public.community_likes l where l.post_id = p.id)
  from public.community_posts p join public.community_partners a on a.user_id = p.author_id
  where p.approved is not null and not p.hidden and p.review_state <> 'deleted'
    and (p_slug is null or p.slug = p_slug)
    and (p_topic is null or p.approved->>'topic' = p_topic)
  order by p.pinned desc, p.published_at desc, p.id
  limit greatest(1, least(coalesce(p_limit, 8), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

create function public.og_community_comments(p_post_id uuid, p_offset integer, p_limit integer)
returns table (id uuid, display_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.display_name, c.body, c.created_at
  from public.community_comments c join public.community_posts p on p.id = c.post_id
  where c.post_id = p_post_id and c.status = 'approved'
    and p.approved is not null and not p.hidden and p.review_state <> 'deleted'
  order by c.created_at desc, c.id
  limit greatest(1, least(coalesce(p_limit, 20), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

create function public.og_submit_post(p_id uuid, p_author uuid, p_slug text, p_content jsonb, p_revision integer)
returns void language plpgsql set search_path = ''
as $$
begin
  perform 1 from public.community_partners where user_id = p_author and status = 'active' for update;
  if not found then raise exception 'PARTNER_INACTIVE'; end if;
  if p_revision = 0 then
    insert into public.community_posts (id, author_id, slug, pending) values (p_id, p_author, p_slug, p_content);
  else
    update public.community_posts set pending = p_content, review_state = 'pending', review_reason = null,
      updated_at = now(), revision = revision + 1
    where id = p_id and author_id = p_author and revision = p_revision and review_state in ('approved', 'changes');
    if not found then raise exception 'POST_CHANGED'; end if;
  end if;
end
$$;

create function public.og_moderate_post(p_id uuid, p_admin uuid, p_revision integer, p_decision text, p_reason text)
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

create function public.og_submit_comment(p_post_id uuid, p_guest text, p_name text, p_body text)
returns void language plpgsql set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_guest));
  perform 1 from public.community_posts where id = p_post_id
    and approved is not null and not hidden and review_state <> 'deleted' for share;
  if not found then raise exception 'POST_UNAVAILABLE'; end if;
  if exists (select 1 from public.community_comments where guest_key = p_guest and created_at > now() - interval '30 seconds')
    then raise exception 'COMMENT_RATE'; end if;
  insert into public.community_comments (post_id, guest_key, display_name, body) values (p_post_id, p_guest, p_name, p_body);
end
$$;

create function public.og_set_like(p_post_id uuid, p_guest text, p_liked boolean)
returns void language plpgsql set search_path = ''
as $$
begin
  perform 1 from public.community_posts where id = p_post_id
    and approved is not null and not hidden and review_state <> 'deleted' for share;
  if not found then raise exception 'POST_UNAVAILABLE'; end if;
  if p_liked then
    insert into public.community_likes (post_id, guest_key) values (p_post_id, p_guest) on conflict do nothing;
  else
    delete from public.community_likes where post_id = p_post_id and guest_key = p_guest;
  end if;
end
$$;

revoke all on function public.og_community_feed(text, text, integer, integer), public.og_community_comments(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.og_community_feed(text, text, integer, integer), public.og_community_comments(uuid, integer, integer) to anon, authenticated, service_role;

revoke all on function public.og_submit_post(uuid, uuid, text, jsonb, integer),
  public.og_moderate_post(uuid, uuid, integer, text, text), public.og_submit_comment(uuid, text, text, text),
  public.og_set_like(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.og_submit_post(uuid, uuid, text, jsonb, integer),
  public.og_moderate_post(uuid, uuid, integer, text, text), public.og_submit_comment(uuid, text, text, text),
  public.og_set_like(uuid, text, boolean) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-images', 'community-images', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);
