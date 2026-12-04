alter table public.products
  add column images jsonb not null default '[]'::jsonb,
  add constraint products_images_list check (
    case when jsonb_typeof(images) = 'array' then jsonb_array_length(images) <= 6 else false end
  );
