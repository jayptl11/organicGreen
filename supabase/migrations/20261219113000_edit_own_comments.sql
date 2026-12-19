begin;

alter table public.community_comments add column revision integer not null default 0;

create or replace function public.og_ai_finish_review(p_kind text,p_id uuid,p_revision integer,p_attempt uuid,p_verdict text,p_reason text,p_error boolean)
returns boolean language plpgsql set search_path = '' as $$
declare job public.og_ai_reviews; current_config integer; comment_policy boolean; applied boolean := false; linked_post uuid;
begin
  select revision, (p_kind='comment' and (comment_review is not null or (p_kind='comment' and provider='deepseek' and capabilities @> '{"commentModeration":true}'::jsonb))) into current_config, comment_policy
  from public.og_ai_settings where singleton and coalesce((case when p_kind='comment' then comment_review else post_review end)->>'mode', case when (p_kind='comment' and provider='deepseek' and capabilities @> '{"commentModeration":true}'::jsonb) then 'auto' else moderation_mode end)='auto' for share;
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
      select c.post_id into linked_post from public.community_comments c where c.id=p_id and c.status='pending' and c.revision=p_revision;
      perform 1 from public.community_posts where id=linked_post and approved is not null and not hidden and review_state<>'deleted' for share;
      if found then
        update public.community_comments set status=case when p_verdict='clean' then 'approved' else 'deleted' end,
          reviewed_at=now(),reviewed_by=null where id=p_id and status='pending' and revision=p_revision;
        applied := found;
      end if;
    end if;
  end if;
  update public.og_ai_reviews set state=case when p_error then 'error' else 'complete' end,
    verdict=p_verdict,reason=left(p_reason,300),auto_applied=applied,finished_at=now()
    where subject_kind=p_kind and subject_id=p_id and revision=p_revision and attempt=p_attempt;
  return applied;
end $$;

commit;
