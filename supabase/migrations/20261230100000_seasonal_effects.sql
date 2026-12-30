begin;
alter table public.site_content drop constraint site_content_section_check;
alter table public.site_content add constraint site_content_section_check check (section in (
  'about-hero', 'about-story', 'about-cta', 'home-hero', 'home-intro', 'home-journey', 'home-cta', 'contact-hero', 'contact-details', 'seasonal-effects'
));
commit;
