begin;

alter table public.og_ai_reviews drop constraint if exists og_ai_reviews_verdict_check;
alter table public.og_ai_reviews add constraint og_ai_reviews_verdict_check
  check (verdict in ('clean','spam','review','reject'));

update public.og_ai_settings
set capabilities = jsonb_set(capabilities, '{commentModeration}', 'true'::jsonb),
  revision = revision + 1, updated_at = now()
where singleton and provider = 'deepseek' and encrypted_key <> ''
  and not capabilities @> '{"commentModeration":true}'::jsonb;

create or replace function public.og_ai_claim_review(p_kind text, p_id uuid, p_revision integer, p_attempt uuid, p_config integer, p_retry boolean)
returns boolean language plpgsql set search_path = '' as $$
declare settings public.og_ai_settings;
  job public.og_ai_reviews;
  seconds bigint := floor(extract(epoch from now()));
  day_start bigint := (seconds + 25200) / 86400 * 86400 - 25200;
  exhausted boolean;
begin
  select * into settings from public.og_ai_settings where singleton and revision=p_config and (moderation_mode<>'off' or (p_kind='comment' and provider='deepseek' and capabilities @> '{"commentModeration":true}'::jsonb)) for share;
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

create or replace function public.og_ai_finish_review(p_kind text,p_id uuid,p_revision integer,p_attempt uuid,p_verdict text,p_reason text,p_error boolean)
returns boolean language plpgsql set search_path = '' as $$
declare job public.og_ai_reviews; current_config integer; comment_policy boolean; applied boolean := false; linked_post uuid;
begin
  select revision, (p_kind='comment' and provider='deepseek' and capabilities @> '{"commentModeration":true}'::jsonb) into current_config, comment_policy
  from public.og_ai_settings where singleton and (moderation_mode='auto' or (p_kind='comment' and provider='deepseek' and capabilities @> '{"commentModeration":true}'::jsonb)) for share;
  select * into job from public.og_ai_reviews where subject_kind=p_kind and subject_id=p_id
    and revision=p_revision and attempt=p_attempt and state='running' for update;
  if not found then return false; end if;
  if not p_error and job.config_revision=current_config and
    (p_verdict='clean' or (comment_policy and p_verdict in ('spam','reject'))) then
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
        update public.community_comments set status=case when p_verdict='clean' then 'approved' else 'deleted' end,
          reviewed_at=now(),reviewed_by=null where id=p_id and status='pending';
        applied := found;
      end if;
    end if;
  end if;
  update public.og_ai_reviews set state=case when p_error then 'error' else 'complete' end,
    verdict=p_verdict,reason=left(p_reason,300),auto_applied=applied,finished_at=now()
    where subject_kind=p_kind and subject_id=p_id and revision=p_revision and attempt=p_attempt;
  return applied;
end $$;

create or replace function public.og_submit_comment_v2(p_post_id uuid, p_guest text, p_name text, p_body text)
returns uuid language plpgsql set search_path = '' as $$
declare new_id uuid;
begin
  perform 1 from public.community_posts where id=p_post_id and approved is not null and not hidden and review_state<>'deleted' for share;
  if not found then raise exception 'POST_UNAVAILABLE'; end if;
  insert into public.community_comments(post_id,guest_key,display_name,body) values(p_post_id,p_guest,p_name,p_body) returning id into new_id;
  return new_id;
end $$;

commit;
