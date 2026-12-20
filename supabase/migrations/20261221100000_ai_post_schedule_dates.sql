begin;

alter table public.og_ai_post_settings
  add column recurrence jsonb not null default '{"kind":"daily"}'
  check (jsonb_typeof(recurrence) = 'object' and coalesce(recurrence->>'kind','') in ('daily','weekly','once'));

create function public.og_ai_post_slots(p_mode text,p_time text,p_extra jsonb,p_recurrence jsonb)
returns table (id text,mode text,run_time text,recurrence jsonb) language sql immutable set search_path = '' as $$
  select 'main',p_mode,p_time,p_recurrence
  union all
  select item->>'id',item->>'mode',item->>'run_time',item->'recurrence' from jsonb_array_elements(p_extra) as item
$$;

create function public.og_ai_post_runs_on(p_recurrence jsonb,p_date date)
returns boolean language sql stable set search_path = '' as $$
  select case coalesce(p_recurrence->>'kind','daily')
    when 'daily' then true
    when 'once' then p_recurrence->>'date' = to_char(p_date,'YYYY-MM-DD')
    when 'weekly' then (p_recurrence->'weekdays') @> jsonb_build_array(extract(dow from p_date)::integer)
    else false
  end
$$;

create or replace function public.og_ai_claim_post_run(p_date date,p_attempt uuid,p_retry boolean,p_slot text,p_revision integer)
returns setof public.og_ai_post_runs language sql set search_path = '' as $$
  with config as (
    select * from public.og_ai_post_settings where singleton and revision=p_revision for share
  )
  insert into public.og_ai_post_runs(run_date,state,attempt,lease_until,slot_id,scheduled_time)
    select p_date,'running',p_attempt,now()+interval '4 minutes',slot.id,slot.run_time
    from config cross join lateral public.og_ai_post_slots(config.mode,config.run_time,config.extra_schedules,config.recurrence) as slot
    where slot.id=p_slot and slot.mode in ('review','auto')
      and p_date <= (now() at time zone 'Asia/Ho_Chi_Minh')::date
      and case when p_retry then exists(select 1 from public.og_ai_post_runs where run_date=p_date and slot_id=p_slot)
        else public.og_ai_post_runs_on(slot.recurrence,p_date) end
  on conflict(run_date,slot_id) do update set state='running',attempt=p_attempt,lease_until=excluded.lease_until,error=null,updated_at=now()
    where (p_retry and og_ai_post_runs.state='error')
      or (og_ai_post_runs.state='running' and og_ai_post_runs.lease_until<now())
  returning *
$$;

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
    cross join lateral public.og_ai_post_slots(config.mode,config.run_time,config.extra_schedules,config.recurrence) as slot
    where config.singleton and slot.mode in ('review','auto') and public.og_ai_post_runs_on(slot.recurrence,local_now::date)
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

revoke all on function public.og_ai_post_slots(text,text,jsonb,jsonb), public.og_ai_post_runs_on(jsonb,date) from public,anon,authenticated;
grant execute on function public.og_ai_post_slots(text,text,jsonb,jsonb), public.og_ai_post_runs_on(jsonb,date) to service_role;

commit;
