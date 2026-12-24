begin;

alter table public.community_posts
  add column admin_author_id uuid,
  drop constraint og_community_system_author;

alter table public.community_posts add constraint og_community_system_author check (
  (author_id is not null and admin_author_id is null)
  or (author_id is null and (
    (admin_author_id is null
      and (approved is null or approved->>'ai_generated' is not distinct from 'true')
      and (pending is null or pending->>'ai_generated' is not distinct from 'true'))
    or (admin_author_id is not null
      and (approved->>'ai_generated') is distinct from 'true'
      and (pending->>'ai_generated') is distinct from 'true')
  ) and (approved is not null or pending is not null or review_state = 'deleted'))
);

commit;
