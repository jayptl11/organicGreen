create function public.og_ai_accept_chat(p_session text, p_ip text, p_revision integer)
returns boolean language plpgsql set search_path = '' as $$
declare
  slot_start bigint := floor(extract(epoch from now()))::bigint / 600 * 600;
begin
  perform 1 from public.og_ai_settings where singleton and revision = p_revision and chat_enabled for share;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtext('og-ai-chat-quota'));
  if coalesce((select u.requests from public.og_ai_usage u where u.bucket = p_session and u.window_start = slot_start), 0) >= 10
    or coalesce((select u.requests from public.og_ai_usage u where u.bucket = p_ip and u.window_start = slot_start), 0) >= 30 then
    return false;
  end if;
  insert into public.og_ai_usage values (p_session, slot_start, 1), (p_ip, slot_start, 1)
    on conflict on constraint og_ai_usage_pkey do update set requests = public.og_ai_usage.requests + 1;
  delete from public.og_ai_usage u where u.window_start < slot_start - 604800;
  return true;
end $$;

create function public.og_ai_take_model(p_revision integer)
returns boolean language plpgsql set search_path = '' as $$
declare
  daily_limit integer;
  day_start bigint := (floor(extract(epoch from now()))::bigint + 25200) / 86400 * 86400 - 25200;
begin
  select chat_daily_limit into daily_limit from public.og_ai_settings where singleton and revision = p_revision and chat_enabled for share;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtext('og-ai-chat-quota'));
  if coalesce((select requests from public.og_ai_usage where bucket = 'chat' and window_start = day_start), 0) >= daily_limit then
    return false;
  end if;
  insert into public.og_ai_usage values ('chat', day_start, 1)
    on conflict (bucket, window_start) do update set requests = public.og_ai_usage.requests + 1;
  return true;
end $$;

create function public.og_ai_chat_search_key(value text)
returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(replace(regexp_replace(normalize(lower(value), NFD), '[̀-ͯ]', '', 'g'), 'đ', 'd'), '[^a-z0-9+]+', ' ', 'g'))
$$;

create function public.og_ai_find_chat_excerpts(p_terms text[], p_question text, p_codes text[])
returns table(title text, excerpt text) language sql stable set search_path = '' as $$
  select d.title, best.excerpt
  from public.og_ai_documents d
  cross join lateral (select public.og_ai_chat_search_key(d.title) as title_key) name
  cross join lateral (
    select p.value->>'excerpt' as excerpt,
      matches.words + case when matches.named then 30 else 0 end + case when matches.code then 50 else 0 end as score
    from jsonb_array_elements(d.passages) with ordinality p(value, position)
    cross join lateral (
      select (select count(*) from unnest(p_terms) term where p.value->'terms' ? term) as words,
        name.title_key <> '' and strpos(' ' || p_question || ' ', ' ' || name.title_key || ' ') > 0 as named,
        exists(select 1 from unnest(p_codes) code where code <> '' and (
          strpos(' ' || name.title_key || ' ', ' ' || code || ' ') > 0 or
          strpos(' ' || public.og_ai_chat_search_key(p.value->>'excerpt') || ' ', ' ' || code || ' ') > 0
        )) as code
    ) matches
    where matches.words >= 2 or matches.named or matches.code
    order by score desc, p.position
    limit 1
  ) best
  where d.enabled
  order by best.score desc, d.created_at desc
  limit 3
$$;

create table public.og_ai_unanswered (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 1 and 300),
  reason text not null check (reason in ('missing_data', 'missing_feed', 'bad_evidence', 'invalid_reply', 'unavailable')),
  created_at timestamptz not null default now()
);
create index og_ai_unanswered_created on public.og_ai_unanswered (created_at desc);
alter table public.og_ai_unanswered enable row level security;
revoke all on public.og_ai_unanswered from public, anon, authenticated;
grant select, insert, delete on public.og_ai_unanswered to service_role;

revoke all on function public.og_ai_accept_chat(text,text,integer), public.og_ai_take_model(integer),
  public.og_ai_chat_search_key(text), public.og_ai_find_chat_excerpts(text[],text,text[]) from public, anon, authenticated;
grant execute on function public.og_ai_accept_chat(text,text,integer), public.og_ai_take_model(integer),
  public.og_ai_chat_search_key(text), public.og_ai_find_chat_excerpts(text[],text,text[]) to service_role;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('organic-green-prune-unanswered-chat', '20 17 * * *',
      $job$delete from public.og_ai_unanswered where created_at < now() - interval '30 days'$job$);
  end if;
end $$;
