begin;

create table public.og_ai_connections (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 80),
  provider text not null check (provider in ('deepseek','gemini','openai','claude','compatible','cloudflare')),
  base_url text not null default '',
  account_id text not null default '',
  encrypted_key text not null,
  revision integer not null default 1
);
alter table public.og_ai_settings add column connection_id uuid references public.og_ai_connections(id);
alter table public.og_ai_documents add column allow_public_posts boolean not null default false;

create table public.og_ai_post_settings (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'off' check (mode in ('off','review','auto')),
  run_time text not null default '08:00' check (run_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  topic text not null default 'kinh-nghiem' check (topic in ('kinh-nghiem','hoi-dap','nhat-ky')),
  subjects jsonb not null default '["Bảo quản thức ăn chăn nuôi","Đọc nhãn bao bì","Chọn thức ăn theo giai đoạn"]' check (jsonb_typeof(subjects) = 'array'),
  writer_id uuid references public.og_ai_connections(id),
  writer_model text not null default '',
  image_id uuid references public.og_ai_connections(id),
  image_model text not null default '@cf/black-forest-labs/flux-2-klein-4b',
  revision integer not null default 1
);
insert into public.og_ai_post_settings default values;

create table public.og_ai_post_runs (
  run_date date primary key,
  post_id uuid not null unique default gen_random_uuid(),
  state text not null check (state in ('running','review','published','error')),
  attempt uuid not null,
  lease_until timestamptz not null,
  subject text,
  draft jsonb,
  image_file text,
  image_size integer,
  error text,
  updated_at timestamptz not null default now()
);

alter table public.og_ai_connections enable row level security;
alter table public.og_ai_post_settings enable row level security;
alter table public.og_ai_post_runs enable row level security;
revoke all on public.og_ai_connections,public.og_ai_post_settings,public.og_ai_post_runs from public,anon,authenticated;
grant select,insert,update on public.og_ai_connections,public.og_ai_post_settings,public.og_ai_post_runs to service_role;

create function public.og_ai_update_connection(p_id uuid,p_revision integer,p_label text,p_encrypted text,p_actor uuid)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.og_ai_connections set label=p_label, encrypted_key=coalesce(p_encrypted,encrypted_key), revision=revision+1
    where id=p_id and revision=p_revision;
  if not found then return false; end if;
  if p_encrypted is not null then
    update public.og_ai_settings set encrypted_key=p_encrypted, revision=revision+1, updated_at=now(), updated_by=p_actor
      where singleton and connection_id=p_id;
  end if;
  return true;
end $$;

create function public.og_ai_bind_chat(p_id uuid,p_connection_revision integer,p_revision integer,p_config jsonb,p_actor uuid)
returns boolean language plpgsql set search_path = '' as $$
declare c public.og_ai_connections%rowtype;
begin
  select * into c from public.og_ai_connections where id=p_id and revision=p_connection_revision and provider<>'cloudflare' for update;
  if not found then return false; end if;
  if p_revision=0 then
    insert into public.og_ai_settings(singleton,provider,model,base_url,encrypted_key,capabilities,chat_enabled,moderation_mode,
      chat_daily_limit,moderation_daily_limit,revision,updated_by,connection_id)
    values(true,c.provider,p_config->>'model',c.base_url,c.encrypted_key,p_config->'capabilities',(p_config->>'chat_enabled')::boolean,
      p_config->>'moderation_mode',(p_config->>'chat_daily_limit')::integer,(p_config->>'moderation_daily_limit')::integer,1,p_actor,c.id)
    on conflict(singleton) do nothing;
  else
    update public.og_ai_settings set provider=c.provider,model=p_config->>'model',base_url=c.base_url,encrypted_key=c.encrypted_key,
      capabilities=p_config->'capabilities',chat_enabled=(p_config->>'chat_enabled')::boolean,moderation_mode=p_config->>'moderation_mode',
      chat_daily_limit=(p_config->>'chat_daily_limit')::integer,moderation_daily_limit=(p_config->>'moderation_daily_limit')::integer,
      revision=revision+1,updated_by=p_actor,updated_at=now(),connection_id=c.id
    where singleton and revision=p_revision;
  end if;
  return found;
end $$;

alter table public.community_posts alter column author_id drop not null;
alter table public.community_posts add constraint og_community_system_author
  check (author_id is not null or ((approved is null or approved->>'ai_generated' is not distinct from 'true')
    and (pending is null or pending->>'ai_generated' is not distinct from 'true')
    and (approved is not null or pending is not null or review_state='deleted')));

create or replace function public.og_community_feed_v2(p_slug text,p_topic text,p_author uuid,p_offset integer,p_limit integer)
returns table (id uuid,slug text,author_name text,author_id uuid,content jsonb,published_at timestamptz,pinned boolean,likes integer)
language sql stable security definer set search_path = '' as $$
  select p.id,p.slug,coalesce(a.display_name,'Organic Green'),
    case when a.status='active' and not a.profile_hidden then a.user_id end,
    p.approved,p.published_at,p.pinned,
    (select count(*)::integer from public.community_likes l where l.post_id=p.id)
  from public.community_posts p left join public.community_partners a on a.user_id=p.author_id
  where p.approved is not null and not p.hidden and p.review_state<>'deleted'
    and (p_slug is null or p.slug=p_slug)
    and (p_topic is null or p.approved->>'topic'=p_topic)
    and (p_author is null or p.author_id=p_author)
  order by p.pinned desc,p.published_at desc,p.id
  limit greatest(1,least(coalesce(p_limit,8),30)) offset greatest(0,coalesce(p_offset,0))
$$;

create function public.og_ai_claim_post_run(p_date date,p_attempt uuid,p_retry boolean)
returns setof public.og_ai_post_runs language sql set search_path = '' as $$
  insert into public.og_ai_post_runs(run_date,state,attempt,lease_until)
    select p_date,'running',p_attempt,now()+interval '4 minutes'
    where p_date <= (now() at time zone 'Asia/Ho_Chi_Minh')::date
      and exists (select 1 from public.og_ai_post_settings where singleton and mode<>'off')
      and (not p_retry or exists(select 1 from public.og_ai_post_runs where run_date=p_date))
  on conflict(run_date) do update set state='running',attempt=p_attempt,lease_until=excluded.lease_until,error=null,updated_at=now()
    where (p_retry and og_ai_post_runs.state='error')
      or (og_ai_post_runs.state='running' and og_ai_post_runs.lease_until<now())
  returning *
$$;

create function public.og_ai_finish_post_run(p_date date,p_attempt uuid,p_revision integer,p_content jsonb)
returns text language plpgsql set search_path = '' as $$
declare config public.og_ai_post_settings%rowtype;
declare job public.og_ai_post_runs%rowtype;
declare outcome text;
begin
  select * into config from public.og_ai_post_settings where singleton for share;
  select * into job from public.og_ai_post_runs where run_date=p_date and attempt=p_attempt and state='running' for update;
  if not found then return 'stale'; end if;
  if config.mode='off' or config.revision<>p_revision then
    update public.og_ai_post_runs set state='error',error='Lịch đã tắt hoặc đổi cấu hình. Có thể thử lại.',updated_at=now() where run_date=p_date;
    return 'error';
  end if;
  if job.image_file is null or p_content->>'ai_generated' is distinct from 'true' or
     p_content->'images' is distinct from jsonb_build_array(job.image_file) then raise exception 'AI_POST_INVALID'; end if;
  outcome := case when config.mode='auto' then 'published' else 'review' end;
  insert into public.community_posts(id,slug,author_id,approved,pending,review_state,published_at)
    values(job.post_id,'organic-green-'||p_date::text||'-'||left(replace(job.post_id::text,'-',''),12),null,
      case when outcome='published' then p_content end,case when outcome='review' then p_content end,
      case when outcome='published' then 'approved' else 'pending' end,case when outcome='published' then now() end);
  update public.og_ai_post_runs set state=outcome,error=null,updated_at=now() where run_date=p_date;
  return outcome;
end $$;

create function public.og_ai_edit_pending_post(p_id uuid,p_revision integer,p_title text,p_body text)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.community_posts set pending=pending||jsonb_build_object('title',p_title,'body',p_body),
    review_state='pending',review_reason=null,revision=revision+1,updated_at=now()
    where id=p_id and revision=p_revision and author_id is null and pending->>'ai_generated'='true'
      and review_state in ('pending','changes') and char_length(p_title) between 1 and 120 and char_length(p_body) between 1 and 6000;
  return found;
end $$;

create function public.og_ai_dispatch_daily()
returns void language plpgsql set search_path = '' as $$
declare local_now timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
declare target text;
declare secret text;
begin
  if not exists (select 1 from public.og_ai_post_settings where singleton and mode<>'off'
    and local_now between local_now::date+run_time::time and local_now::date+run_time::time+interval '10 minutes')
    or exists (select 1 from public.og_ai_post_runs where run_date=local_now::date and (state<>'running' or lease_until>now()))
    or to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then return; end if;
  select decrypted_secret into target from vault.decrypted_secrets where name='og_ai_posts_cron_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name='og_ai_posts_cron_secret';
  if target like 'https://%' and secret is not null and length(secret)>=32 then
    perform net.http_post(url:=target,headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||secret),
      body:='{}'::jsonb,timeout_milliseconds:=160000);
  end if;
end $$;

revoke all on function public.og_ai_update_connection(uuid,integer,text,text,uuid),
  public.og_ai_bind_chat(uuid,integer,integer,jsonb,uuid),public.og_ai_claim_post_run(date,uuid,boolean),
  public.og_ai_finish_post_run(date,uuid,integer,jsonb),public.og_ai_edit_pending_post(uuid,integer,text,text),
  public.og_ai_dispatch_daily() from public,anon,authenticated;
grant execute on function public.og_ai_update_connection(uuid,integer,text,text,uuid),
  public.og_ai_bind_chat(uuid,integer,integer,jsonb,uuid),public.og_ai_claim_post_run(date,uuid,boolean),
  public.og_ai_finish_post_run(date,uuid,integer,jsonb),public.og_ai_edit_pending_post(uuid,integer,text,text),
  public.og_ai_dispatch_daily() to service_role;

do $$
begin
  if to_regnamespace('net') is null and exists (select 1 from pg_available_extensions where name='pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
  if to_regnamespace('cron') is null and exists (select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if to_regnamespace('cron') is not null then
    perform cron.schedule('og-ai-community-daily','* * * * *','select public.og_ai_dispatch_daily()');
  end if;
end $$;

commit;
