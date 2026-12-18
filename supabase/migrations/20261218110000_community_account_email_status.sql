begin;

create function public.og_community_email_status(p_email text)
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select case
      when u.deleted_at is not null or u.banned_until > now() then 'registered'
      when u.email_confirmed_at is not null and (p.status = 'active' or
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
