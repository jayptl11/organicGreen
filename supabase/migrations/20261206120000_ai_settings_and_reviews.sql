create table public.og_ai_settings (
  singleton boolean primary key default true check (singleton),
  provider text not null check (provider in ('openai','gemini','claude','compatible')),
  model text not null,
  base_url text not null default '',
  encrypted_key text not null,
  capabilities jsonb not null,
  chat_enabled boolean not null default false,
  moderation_mode text not null default 'off' check (moderation_mode in ('off','suggest','auto')),
  chat_daily_limit integer not null check (chat_daily_limit between 1 and 10000),
  moderation_daily_limit integer not null check (moderation_daily_limit between 1 and 10000),
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table public.og_ai_usage (
  bucket text not null,
  window_start bigint not null,
  requests integer not null default 0,
  primary key (bucket, window_start)
);

create table public.og_ai_reviews (
  subject_kind text not null check (subject_kind in ('post','comment')),
  subject_id uuid not null,
  revision integer not null,
  attempt uuid not null,
  config_revision integer not null,
  provider text not null,
  model text not null,
  state text not null check (state in ('running','complete','error')),
  verdict text check (verdict in ('clean','spam','review')),
  reason text,
  auto_applied boolean not null default false,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (subject_kind, subject_id, revision)
);

alter table public.og_ai_settings enable row level security;
alter table public.og_ai_usage enable row level security;
alter table public.og_ai_reviews enable row level security;
revoke all on public.og_ai_settings, public.og_ai_usage, public.og_ai_reviews from public, anon, authenticated;
grant select, insert, update, delete on public.og_ai_settings, public.og_ai_usage, public.og_ai_reviews to service_role;

create function public.og_ai_take_chat(p_session text, p_revision integer)
returns boolean language plpgsql set search_path = '' as $$
declare settings public.og_ai_settings;
  seconds bigint := floor(extract(epoch from now()));
  day_start bigint := (seconds + 25200) / 86400 * 86400 - 25200;
  session_start bigint := seconds / 600 * 600;
begin
  select * into settings from public.og_ai_settings where singleton and revision = p_revision and chat_enabled for share;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtext('og-ai-chat-quota'));
  if coalesce((select requests from public.og_ai_usage where bucket='chat' and window_start=day_start), 0) >= settings.chat_daily_limit
    or coalesce((select requests from public.og_ai_usage where bucket=p_session and window_start=session_start), 0) >= 10 then return false; end if;
  insert into public.og_ai_usage values ('chat',day_start,1),(p_session,session_start,1)
    on conflict (bucket,window_start) do update set requests = public.og_ai_usage.requests + 1;
  delete from public.og_ai_usage where window_start < seconds - 86400 * 7;
  return true;
end $$;

create function public.og_ai_claim_review(p_kind text, p_id uuid, p_revision integer, p_attempt uuid, p_config integer, p_retry boolean)
returns boolean language plpgsql set search_path = '' as $$
declare settings public.og_ai_settings;
  job public.og_ai_reviews;
  seconds bigint := floor(extract(epoch from now()));
  day_start bigint := (seconds + 25200) / 86400 * 86400 - 25200;
  exhausted boolean;
begin
  select * into settings from public.og_ai_settings where singleton and revision=p_config and moderation_mode<>'off' for share;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtext('og-ai-moderation-quota'));
  select * into job from public.og_ai_reviews where subject_kind=p_kind and subject_id=p_id and revision=p_revision for update;
  if found and (not p_retry or (job.state='running' and job.started_at > now() - interval '3 minutes')) then return false; end if;
  exhausted := coalesce((select requests from public.og_ai_usage where bucket='moderation' and window_start=day_start),0) >= settings.moderation_daily_limit;
  insert into public.og_ai_reviews (subject_kind,subject_id,revision,attempt,config_revision,provider,model,state,verdict,reason,finished_at)
    values (p_kind,p_id,p_revision,p_attempt,p_config,settings.provider,settings.model,case when exhausted then 'error' else 'running' end,
      case when exhausted then 'review' end,case when exhausted then 'Đã hết lượt duyệt AI hôm nay.' end,case when exhausted then now() end)
    on conflict (subject_kind,subject_id,revision) do update set attempt=p_attempt,config_revision=p_config,
      provider=settings.provider,model=settings.model,state=excluded.state,verdict=excluded.verdict,reason=excluded.reason,
      auto_applied=false,started_at=now(),finished_at=excluded.finished_at;
  if exhausted then return false; end if;
  insert into public.og_ai_usage values ('moderation',day_start,1)
    on conflict (bucket,window_start) do update set requests=public.og_ai_usage.requests+1;
  return true;
end $$;

create function public.og_ai_finish_review(p_kind text,p_id uuid,p_revision integer,p_attempt uuid,p_verdict text,p_reason text,p_error boolean)
returns boolean language plpgsql set search_path = '' as $$
declare job public.og_ai_reviews; current_config integer; applied boolean := false; linked_post uuid;
begin
  select revision into current_config from public.og_ai_settings where singleton and moderation_mode='auto' for share;
  select * into job from public.og_ai_reviews where subject_kind=p_kind and subject_id=p_id
    and revision=p_revision and attempt=p_attempt and state='running' for update;
  if not found then return false; end if;
  if not p_error and p_verdict='clean' and job.config_revision=current_config then
    if p_kind='post' then
      update public.community_posts p set approved=p.pending,pending=null,review_state='approved',review_reason=null,
        published_at=coalesce(p.published_at,now()),revision=p.revision+1,updated_at=now(),reviewed_at=now(),reviewed_by=null
        where p.id=p_id and p.revision=p_revision and p.review_state='pending' and p.pending is not null and not p.hidden
          and exists (select 1 from public.community_partners a where a.user_id=p.author_id and a.status='active');
      applied := found;
    elsif p_kind='comment' then
      select c.post_id into linked_post from public.community_comments c where c.id=p_id and c.status='pending';
      perform 1 from public.community_posts where id=linked_post and approved is not null and not hidden and review_state<>'deleted' for share;
      if found then
        update public.community_comments set status='approved',reviewed_at=now(),reviewed_by=null where id=p_id and status='pending';
        applied := found;
      end if;
    end if;
  end if;
  update public.og_ai_reviews set state=case when p_error then 'error' else 'complete' end,
    verdict=p_verdict,reason=left(p_reason,300),auto_applied=applied,finished_at=now()
    where subject_kind=p_kind and subject_id=p_id and revision=p_revision and attempt=p_attempt;
  return applied;
end $$;

create function public.og_submit_comment_v2(p_post_id uuid, p_guest text, p_name text, p_body text)
returns uuid language plpgsql set search_path = '' as $$
declare new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_guest));
  perform 1 from public.community_posts where id=p_post_id and approved is not null and not hidden and review_state<>'deleted' for share;
  if not found then raise exception 'POST_UNAVAILABLE'; end if;
  if exists(select 1 from public.community_comments where guest_key=p_guest and created_at>now()-interval '30 seconds')
    then raise exception 'COMMENT_RATE'; end if;
  insert into public.community_comments(post_id,guest_key,display_name,body) values(p_post_id,p_guest,p_name,p_body) returning id into new_id;
  return new_id;
end $$;

create or replace function public.og_submit_comment(p_post_id uuid, p_guest text, p_name text, p_body text)
returns void language plpgsql set search_path = '' as $$
begin
  perform public.og_submit_comment_v2(p_post_id,p_guest,p_name,p_body);
end $$;

revoke all on function public.og_ai_take_chat(text,integer), public.og_ai_claim_review(text,uuid,integer,uuid,integer,boolean),
  public.og_ai_finish_review(text,uuid,integer,uuid,text,text,boolean), public.og_submit_comment_v2(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.og_ai_take_chat(text,integer), public.og_ai_claim_review(text,uuid,integer,uuid,integer,boolean),
  public.og_ai_finish_review(text,uuid,integer,uuid,text,text,boolean), public.og_submit_comment_v2(uuid,text,text,text) to service_role;
