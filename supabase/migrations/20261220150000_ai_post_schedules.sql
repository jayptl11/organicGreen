begin;

alter table public.og_ai_post_settings
  add column extra_schedules jsonb not null default '[]'
  check (jsonb_typeof(extra_schedules) = 'array' and jsonb_array_length(extra_schedules) <= 7);

alter table public.og_ai_post_runs
  add column slot_id text not null default 'main',
  add column scheduled_time text,
  drop constraint og_ai_post_runs_pkey,
  add primary key (run_date, slot_id);

create function public.og_ai_post_slots(p_mode text, p_time text, p_extra jsonb)
returns table (id text, mode text, run_time text) language sql immutable set search_path = '' as $$
  select 'main', p_mode, p_time
  union all
  select item->>'id', item->>'mode', item->>'run_time' from jsonb_array_elements(p_extra) as item
$$;

create function public.og_ai_claim_post_run(p_date date,p_attempt uuid,p_retry boolean,p_slot text,p_revision integer)
returns setof public.og_ai_post_runs language sql set search_path = '' as $$
  with config as (
    select * from public.og_ai_post_settings where singleton and revision=p_revision for share
  )
  insert into public.og_ai_post_runs(run_date,state,attempt,lease_until,slot_id,scheduled_time)
    select p_date,'running',p_attempt,now()+interval '4 minutes',slot.id,slot.run_time
    from config cross join lateral public.og_ai_post_slots(config.mode,config.run_time,config.extra_schedules) as slot
    where slot.id=p_slot and slot.mode in ('review','auto')
      and p_date <= (now() at time zone 'Asia/Ho_Chi_Minh')::date
      and (not p_retry or exists(select 1 from public.og_ai_post_runs where run_date=p_date and slot_id=p_slot))
  on conflict(run_date,slot_id) do update set state='running',attempt=p_attempt,lease_until=excluded.lease_until,error=null,updated_at=now()
    where (p_retry and og_ai_post_runs.state='error')
      or (og_ai_post_runs.state='running' and og_ai_post_runs.lease_until<now())
  returning *
$$;

-- The previous application version can still claim the original schedule.
create or replace function public.og_ai_claim_post_run(p_date date,p_attempt uuid,p_retry boolean)
returns setof public.og_ai_post_runs language sql set search_path = '' as $$
  select * from public.og_ai_claim_post_run(p_date,p_attempt,p_retry,'main',
    (select revision from public.og_ai_post_settings where singleton))
$$;

create or replace function public.og_ai_finish_post_run(p_date date,p_attempt uuid,p_revision integer,p_content jsonb)
returns text language plpgsql set search_path = '' as $$
declare config public.og_ai_post_settings%rowtype;
declare job public.og_ai_post_runs%rowtype;
declare slot_mode text;
declare outcome text;
begin
  select * into config from public.og_ai_post_settings where singleton for share;
  select * into job from public.og_ai_post_runs where run_date=p_date and attempt=p_attempt and state='running' for update;
  if not found then return 'stale'; end if;
  select slot.mode into slot_mode from public.og_ai_post_slots(config.mode,config.run_time,config.extra_schedules) as slot
    where slot.id=job.slot_id;
  if slot_mode is null or slot_mode not in ('review','auto') or config.revision<>p_revision then
    update public.og_ai_post_runs set state='error',error='Lịch đã tắt hoặc đổi cấu hình. Có thể thử lại.',updated_at=now()
      where run_date=p_date and slot_id=job.slot_id;
    return 'error';
  end if;
  if job.image_file is null or p_content->>'ai_generated' is distinct from 'true' or
     p_content->'images' is distinct from jsonb_build_array(job.image_file) then raise exception 'AI_POST_INVALID'; end if;
  outcome := case when slot_mode='auto' then 'published' else 'review' end;
  insert into public.community_posts(id,slug,author_id,approved,pending,review_state,published_at)
    values(job.post_id,'organic-green-'||p_date::text||'-'||left(replace(job.post_id::text,'-',''),12),null,
      case when outcome='published' then p_content end,case when outcome='review' then p_content end,
      case when outcome='published' then 'approved' else 'pending' end,case when outcome='published' then now() end);
  update public.og_ai_post_runs set state=outcome,error=null,updated_at=now() where run_date=p_date and slot_id=job.slot_id;
  return outcome;
end $$;

create or replace function public.og_ai_dispatch_daily()
returns void language plpgsql set search_path = '' as $$
declare local_now timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
declare target text;
declare secret text;
declare schedule_id text;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then return; end if;
  for schedule_id in
    select slot.id from public.og_ai_post_settings as config
    cross join lateral public.og_ai_post_slots(config.mode,config.run_time,config.extra_schedules) as slot
    where config.singleton and slot.mode in ('review','auto')
      and local_now between local_now::date+slot.run_time::time and local_now::date+slot.run_time::time+interval '10 minutes'
      and not exists (select 1 from public.og_ai_post_runs as run
        where run.run_date=local_now::date and run.slot_id=slot.id and (run.state<>'running' or run.lease_until>now()))
  loop
    if target is null then
      select decrypted_secret into target from vault.decrypted_secrets where name='og_ai_posts_cron_url';
      select decrypted_secret into secret from vault.decrypted_secrets where name='og_ai_posts_cron_secret';
      if target is null or target not like 'https://%' or secret is null or length(secret)<32 then return; end if;
    end if;
    perform net.http_post(url:=target,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),
      body:=case when schedule_id='main' then '{}'::jsonb else jsonb_build_object('slot',schedule_id) end,timeout_milliseconds:=160000);
  end loop;
end $$;

revoke all on function public.og_ai_post_slots(text,text,jsonb),
  public.og_ai_claim_post_run(date,uuid,boolean,text,integer) from public,anon,authenticated;
grant execute on function public.og_ai_post_slots(text,text,jsonb),
  public.og_ai_claim_post_run(date,uuid,boolean,text,integer) to service_role;

commit;
