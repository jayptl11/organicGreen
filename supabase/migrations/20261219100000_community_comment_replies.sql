begin;

alter table public.community_comments
  add column parent_id uuid references public.community_comments(id),
  add constraint community_comment_cannot_reply_to_self check (parent_id <> id);

create index community_comments_approved_replies on public.community_comments(parent_id, created_at desc, id)
  where parent_id is not null and status = 'approved';
create index community_comments_approved_roots on public.community_comments(post_id, created_at desc, id)
  where parent_id is null and status = 'approved';

create function public.og_community_comment_threads(p_post_id uuid, p_offset integer, p_limit integer)
returns table (id uuid, display_name text, body text, created_at timestamptz, reply_count integer)
language sql stable security definer set search_path = '' as $$
  select c.id, c.display_name, c.body, c.created_at,
    (select count(*)::integer from public.community_comments r where r.parent_id = c.id and r.post_id = c.post_id and r.status = 'approved')
  from public.community_comments c join public.community_posts p on p.id = c.post_id
  where c.post_id = p_post_id and c.status = 'approved' and c.parent_id is null
    and p.approved is not null and not p.hidden and p.review_state <> 'deleted'
  order by c.created_at desc, c.id
  limit greatest(1, least(coalesce(p_limit, 20), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

create or replace function public.og_community_comments(p_post_id uuid, p_offset integer, p_limit integer)
returns table (id uuid, display_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.display_name, c.body, c.created_at
  from public.og_community_comment_threads(p_post_id, p_offset, p_limit) c
  order by c.created_at desc, c.id
$$;

create function public.og_community_comment_replies(p_post_id uuid, p_parent_id uuid, p_offset integer, p_limit integer)
returns table (id uuid, display_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.display_name, r.body, r.created_at
  from public.community_comments r
  join public.community_comments c on c.id = r.parent_id and c.post_id = r.post_id
  join public.community_posts p on p.id = c.post_id
  where c.id = p_parent_id and c.post_id = p_post_id and c.parent_id is null
    and c.status = 'approved' and r.status = 'approved'
    and p.approved is not null and not p.hidden and p.review_state <> 'deleted'
  order by r.created_at desc, r.id
  limit greatest(1, least(coalesce(p_limit, 10), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

create function public.og_submit_comment_reply(p_post_id uuid, p_parent_id uuid, p_guest text, p_name text, p_body text)
returns uuid language plpgsql set search_path = '' as $$
declare new_id uuid;
begin
  perform 1 from public.community_posts where id = p_post_id and approved is not null and not hidden and review_state <> 'deleted' for share;
  if not found then raise exception 'POST_UNAVAILABLE'; end if;
  perform 1 from public.community_comments where id = p_parent_id and post_id = p_post_id
    and status = 'approved' and parent_id is null for share;
  if not found then raise exception 'COMMENT_PARENT_UNAVAILABLE'; end if;
  insert into public.community_comments(post_id, parent_id, guest_key, display_name, body)
    values (p_post_id, p_parent_id, p_guest, p_name, p_body) returning id into new_id;
  return new_id;
end $$;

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
    (select count(*)::integer from public.community_comments c where c.post_id = p.id and c.status = 'approved'
      and (c.parent_id is null or exists (select 1 from public.community_comments parent
        where parent.id = c.parent_id and parent.post_id = c.post_id and parent.status = 'approved' and parent.parent_id is null)))
  from public.community_posts p left join public.community_partners a on a.user_id = p.author_id
  where p.approved is not null and not p.hidden and p.review_state <> 'deleted'
    and (p_slug is null or p.slug = p_slug)
    and (p_topic is null or p.approved->>'topic' = p_topic)
    and (p_author is null or (p.author_id = p_author and a.status = 'active' and not a.profile_hidden))
  order by p.pinned desc, p.published_at desc, p.id
  limit greatest(1, least(coalesce(p_limit, 8), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

revoke all on function public.og_community_comment_threads(uuid,integer,integer),
  public.og_community_comment_replies(uuid,uuid,integer,integer), public.og_submit_comment_reply(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.og_community_comment_threads(uuid,integer,integer),
  public.og_community_comment_replies(uuid,uuid,integer,integer) to anon, authenticated, service_role;
grant execute on function public.og_submit_comment_reply(uuid,uuid,text,text,text) to service_role;

commit;
