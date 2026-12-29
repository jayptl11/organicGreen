begin;
alter table public.leads add column if not exists from_chat boolean not null default false,
  add column if not exists chat_session_id uuid references public.og_chat_sessions(id) on delete set null;
create index if not exists leads_chat_session on public.leads(chat_session_id) where chat_session_id is not null;
create table if not exists public.og_chat_events(
 id uuid primary key, session_key text not null, kind text not null, rating boolean,
 created_at timestamptz not null default now()
);
alter table public.og_chat_events enable row level security;
revoke all on public.og_chat_events from public,anon,authenticated;
grant select,insert,update on public.og_chat_events to service_role;
create index if not exists og_chat_events_recent on public.og_chat_events(created_at);
create or replace function public.og_chat_metrics(since_at timestamptz)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
 'opened',count(*) filter(where kind='open'),
 'asked',count(*) filter(where kind<>'open'),
 'product',count(*) filter(where kind in ('product','product:missing')),
 'price',count(*) filter(where kind in ('price','price:missing')),
 'missing',count(*) filter(where kind like '%:missing'),
 'positive',count(*) filter(where rating),
 'negative',count(*) filter(where not rating),
 'leads',(select count(*) from public.leads where from_chat and created_at>=since_at),
 'contacted',(select count(*) from public.leads where from_chat and created_at>=since_at and status in ('contacted','won')),
 'won',(select count(*) from public.leads where from_chat and created_at>=since_at and status='won')
 ) from public.og_chat_events where created_at>=since_at
$$;
revoke all on function public.og_chat_metrics(timestamptz) from public,anon,authenticated;
grant execute on function public.og_chat_metrics(timestamptz) to service_role;
commit;
