create table public.og_ai_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  file_name text not null check (char_length(file_name) between 1 and 240),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid not null,
  passages jsonb not null check (jsonb_typeof(passages) = 'array')
);

alter table public.og_ai_documents enable row level security;
revoke all on public.og_ai_documents from public, anon, authenticated;
grant select, insert, update, delete on public.og_ai_documents to service_role;

create function public.og_ai_find_document_excerpts(p_terms text[])
returns table(title text, excerpt text) language sql stable set search_path = '' as $$
  select d.title, best.excerpt
  from public.og_ai_documents d
  cross join lateral (
    select p.value->>'excerpt' as excerpt, rank.score
    from jsonb_array_elements(d.passages) with ordinality p(value, position)
    cross join lateral (
      select count(*) as score
      from unnest(p_terms) as q(term)
      where p.value->'terms' ? q.term
    ) rank
    where rank.score > 0
    order by rank.score desc, p.position
    limit 1
  ) best
  where d.enabled
  order by best.score desc, d.created_at desc
  limit 3
$$;

revoke all on function public.og_ai_find_document_excerpts(text[]) from public, anon, authenticated;
grant execute on function public.og_ai_find_document_excerpts(text[]) to service_role;
