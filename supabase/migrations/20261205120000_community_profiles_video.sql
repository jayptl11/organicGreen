alter table public.community_partners
  add column farm_name text not null default '' check (char_length(farm_name) <= 100),
  add column bio text not null default '' check (char_length(bio) <= 500),
  add column avatar_file text,
  add column profile_hidden boolean not null default false;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('community-avatars', 'community-avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('community-videos', 'community-videos', false, 52428800, array['video/mp4']);

-- Keep the earlier feed RPC available during a rolling deploy.
create function public.og_community_feed_v2(p_slug text, p_topic text, p_author uuid, p_offset integer, p_limit integer)
returns table (id uuid, slug text, author_name text, author_id uuid, content jsonb, published_at timestamptz, pinned boolean, likes integer)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.slug, a.display_name,
    case when a.status = 'active' and not a.profile_hidden then a.user_id end,
    p.approved, p.published_at, p.pinned,
    (select count(*)::integer from public.community_likes l where l.post_id = p.id)
  from public.community_posts p join public.community_partners a on a.user_id = p.author_id
  where p.approved is not null and not p.hidden and p.review_state <> 'deleted'
    and (p_slug is null or p.slug = p_slug)
    and (p_topic is null or p.approved->>'topic' = p_topic)
    and (p_author is null or p.author_id = p_author)
  order by p.pinned desc, p.published_at desc, p.id
  limit greatest(1, least(coalesce(p_limit, 8), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

revoke all on function public.og_community_feed_v2(text, text, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.og_community_feed_v2(text, text, uuid, integer, integer) to anon, authenticated, service_role;
