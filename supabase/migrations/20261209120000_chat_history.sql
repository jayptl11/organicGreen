create table public.og_chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index og_chat_sessions_owner_recency on public.og_chat_sessions (user_id, updated_at desc, id);
create index og_chat_sessions_recency on public.og_chat_sessions (updated_at desc, id);

create table public.og_chat_history_turns (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.og_chat_sessions(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 1000),
  reply jsonb not null check (jsonb_typeof(reply) = 'object' and char_length(reply::text) <= 12000),
  context jsonb check (context is null or (jsonb_typeof(context) = 'object' and char_length(context::text) <= 5000)),
  created_at timestamptz not null default now()
);

create index og_chat_history_turns_session_latest on public.og_chat_history_turns (session_id, id desc);
alter table public.og_chat_sessions enable row level security;
alter table public.og_chat_history_turns enable row level security;
revoke all on public.og_chat_sessions, public.og_chat_history_turns from public, anon, authenticated;
grant select on public.og_chat_sessions, public.og_chat_history_turns to authenticated;

create policy "Read own or administer chat sessions" on public.og_chat_sessions
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_og_admin()));
create policy "Read own or administer chat turns" on public.og_chat_history_turns
  for select to authenticated using (exists (select 1 from public.og_chat_sessions s where s.id = session_id));

create function public.og_append_chat_history(p_user uuid, p_session uuid, p_title text, p_question text, p_reply jsonb, p_context jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  session_id uuid;
begin
  if p_session is null then
    insert into public.og_chat_sessions(user_id,title) values(p_user,p_title) returning id into session_id;
  else
    update public.og_chat_sessions set updated_at = now()
      where id = p_session and user_id = p_user returning id into session_id;
    if not found then raise insufficient_privilege using message = 'Chat session unavailable'; end if;
  end if;
  insert into public.og_chat_history_turns(session_id,question,reply,context) values(session_id,p_question,p_reply,p_context);
  return session_id;
end
$$;

revoke all on function public.og_append_chat_history(uuid,uuid,text,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.og_append_chat_history(uuid,uuid,text,text,jsonb,jsonb) to service_role;
