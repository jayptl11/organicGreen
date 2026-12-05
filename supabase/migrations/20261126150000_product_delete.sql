grant delete on public.products to authenticated;

create policy "Administrators delete products" on public.products
  for delete to authenticated using ((select public.is_og_admin()));
