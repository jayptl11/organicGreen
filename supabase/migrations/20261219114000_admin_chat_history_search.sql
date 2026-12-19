create function public.og_search_admin_chat_sessions(p_query text, p_after timestamptz, p_offset integer, p_limit integer)
returns table (id uuid, title text, updated_at timestamptz, user_id uuid)
language sql stable set search_path = '' as $$
  select s.id, s.title, s.updated_at, s.user_id
  from public.og_chat_sessions s
  where (select public.is_og_admin()) and (p_after is null or s.updated_at >= p_after)
    and (coalesce(p_query, '') = '' or
      strpos(lower(s.title), lower(left(p_query, 120))) > 0 or starts_with(s.user_id::text, lower(left(p_query, 36))) or
      exists (select 1 from public.og_chat_history_turns t where t.session_id=s.id
        and strpos(lower(t.question), lower(left(p_query, 120))) > 0))
  order by s.updated_at desc, s.id
  limit greatest(1, least(coalesce(p_limit, 21), 51)) offset greatest(0, coalesce(p_offset, 0))
$$;

revoke all on function public.og_search_admin_chat_sessions(text,timestamptz,integer,integer) from public,anon,authenticated;
grant execute on function public.og_search_admin_chat_sessions(text,timestamptz,integer,integer) to authenticated;
