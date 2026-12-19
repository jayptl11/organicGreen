create function public.og_search_community_posts(p_topic text, p_search text, p_popular boolean, p_offset integer, p_limit integer)
returns table (
  id uuid, slug text, author_name text, author_id uuid, author_avatar text,
  content jsonb, published_at timestamptz, pinned boolean, likes integer, comments integer
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.slug, coalesce(a.display_name, 'Organic Green'),
    case when a.status = 'active' and not a.profile_hidden then a.user_id end,
    case when a.status = 'active' and not a.profile_hidden then a.avatar_file end,
    p.approved, p.published_at, p.pinned,
    (select count(*)::integer from public.community_likes l where l.post_id = p.id) as likes,
    (select count(*)::integer from public.community_comments c where c.post_id = p.id and c.status = 'approved'
      and (c.parent_id is null or exists (select 1 from public.community_comments parent
        where parent.id = c.parent_id and parent.post_id = c.post_id and parent.status = 'approved' and parent.parent_id is null)))
  from public.community_posts p left join public.community_partners a on a.user_id = p.author_id
  where p.approved is not null and not p.hidden and p.review_state <> 'deleted'
    and (p_topic is null or p.approved->>'topic' = p_topic)
    and (coalesce(p_search, '') = '' or strpos(lower(concat_ws(' ', p.approved->>'title', p.approved->>'body')), lower(left(p_search, 120))) > 0)
  order by case when p_popular then (select count(*) from public.community_likes l where l.post_id=p.id) end desc nulls last,
    p.published_at desc, p.id
  limit greatest(1, least(coalesce(p_limit, 8), 30)) offset greatest(0, coalesce(p_offset, 0))
$$;

revoke all on function public.og_search_community_posts(text,text,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.og_search_community_posts(text,text,boolean,integer,integer) to anon,authenticated,service_role;
