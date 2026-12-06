alter table public.og_ai_settings
  drop constraint og_ai_settings_provider_check,
  add constraint og_ai_settings_provider_check
    check (provider in ('openai', 'gemini', 'claude', 'deepseek', 'compatible'));
