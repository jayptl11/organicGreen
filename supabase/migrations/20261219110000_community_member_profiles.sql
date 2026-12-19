begin;

-- The existing profile row also owns posts and stores the posting suspension.
insert into public.community_partners(user_id, email, display_name, status)
select u.id, lower(u.email), left(btrim(u.raw_user_meta_data->>'community_display_name'), 60), 'active'
from auth.users u
where u.email_confirmed_at is not null and u.email is not null and u.deleted_at is null
  and nullif(btrim(u.raw_user_meta_data->>'community_display_name'), '') is not null
  and not exists (select 1 from public.admins a where a.user_id = u.id)
on conflict do nothing;

drop policy if exists "Active partner reads own posts" on public.community_posts;
create policy "Community members read own posts" on public.community_posts for select to authenticated
  using (author_id = (select auth.uid()) and exists (
    select 1 from public.community_partners where user_id = (select auth.uid()) and status in ('active','disabled')
  ));

create function public.og_create_confirmed_community_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and new.email is not null
    and nullif(btrim(new.raw_user_meta_data->>'community_display_name'), '') is not null
    and not exists (select 1 from public.admins a where a.user_id = new.id) then
    insert into public.community_partners(user_id, email, display_name, status)
    values (new.id, lower(new.email), left(btrim(new.raw_user_meta_data->>'community_display_name'), 60), 'active')
    on conflict do nothing;
  end if;
  return new;
end $$;

revoke all on function public.og_create_confirmed_community_profile() from public, anon, authenticated;
create trigger og_community_profile_on_confirm
after update of raw_user_meta_data on auth.users
for each row when (new.email_confirmed_at is not null and
  old.raw_user_meta_data->>'community_full_name' is null and new.raw_user_meta_data->>'community_full_name' is not null)
execute function public.og_create_confirmed_community_profile();

create or replace function public.og_community_email_status(p_email text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when u.deleted_at is not null or u.banned_until > now() then 'registered'
      when u.email_confirmed_at is not null and (p.status in ('active','disabled') or
        (p.user_id is null and nullif(btrim(u.raw_user_meta_data->>'community_display_name'), '') is not null))
        then 'recoverable'
      when u.email_confirmed_at is null and p.user_id is null and a.user_id is null and
        nullif(btrim(u.raw_user_meta_data->>'community_display_name'), '') is not null then 'pending'
      else 'registered'
    end
    from auth.users u
    left join public.community_partners p on p.user_id = u.id
    left join public.admins a on a.user_id = u.id
    where lower(u.email) = lower(btrim(p_email))
    order by (u.email_confirmed_at is not null) desc, u.id
    limit 1
  ), 'new')
$$;
revoke all on function public.og_community_email_status(text) from public, anon, authenticated;
grant execute on function public.og_community_email_status(text) to service_role;

commit;
