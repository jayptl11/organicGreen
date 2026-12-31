begin;
create table if not exists public.og_chat_insights (
  id uuid primary key,
  visit uuid,
  kind text not null check (kind in ('open','ask','view','form','phone','zalo','messenger','submit','model')),
  info jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists og_chat_insights_recent on public.og_chat_insights(created_at,id);
alter table public.og_chat_insights enable row level security;
revoke all on public.og_chat_insights from public,anon,authenticated;
grant select,insert on public.og_chat_insights to service_role;
create table if not exists public.og_chat_prices (
  provider text not null, model text not null,
  effective_from timestamptz not null, effective_to timestamptz,
  input_usd numeric not null check(input_usd>=0),
  output_usd numeric not null check(output_usd>=0),
  source text not null,
  primary key(provider, model, effective_from)
);
alter table public.og_chat_prices enable row level security;
revoke all on public.og_chat_prices from public,anon,authenticated;
grant select on public.og_chat_prices to service_role;
commit;
