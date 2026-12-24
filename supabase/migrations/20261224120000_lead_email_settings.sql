begin;

create table public.og_lead_email_settings (
  singleton boolean primary key default true check (singleton),
  recipient text check (char_length(recipient) between 3 and 254)
);

alter table public.og_lead_email_settings enable row level security;
revoke all on public.og_lead_email_settings from public, anon, authenticated;
grant select, insert, update on public.og_lead_email_settings to service_role;

commit;
