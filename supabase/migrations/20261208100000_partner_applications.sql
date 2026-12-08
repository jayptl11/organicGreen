create table public.community_partner_applications (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  display_name text not null check (char_length(display_name) between 1 and 80),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  farm_name text not null default '' check (char_length(farm_name) <= 100),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((status = 'pending') = (reviewed_at is null))
);

alter table public.community_partner_applications enable row level security;
revoke all on public.community_partner_applications from public, anon, authenticated;
grant select on public.community_partner_applications to authenticated;
grant select, insert, update on public.community_partner_applications to service_role;

create policy "Administrators read partner applications"
  on public.community_partner_applications for select to authenticated
  using ((select public.is_og_admin()));
