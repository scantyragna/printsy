alter table public.shops
  add column if not exists print_settings jsonb not null default '{}'::jsonb,
  add column if not exists logo_path text,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists minutes_per_order integer not null default 5;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shop-logos', 'shop-logos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists shop_logos_add on storage.objects;
create policy shop_logos_add on storage.objects for insert to authenticated
  with check (
    bucket_id = 'shop-logos'
    and (storage.foldername(name))[1] in (
      select id::text from public.shops where owner = auth.uid()
    )
  );

drop policy if exists shop_logos_update on storage.objects;
create policy shop_logos_update on storage.objects for update to authenticated
  using (
    bucket_id = 'shop-logos'
    and (storage.foldername(name))[1] in (
      select id::text from public.shops where owner = auth.uid()
    )
  )
  with check (
    bucket_id = 'shop-logos'
    and (storage.foldername(name))[1] in (
      select id::text from public.shops where owner = auth.uid()
    )
  );

drop policy if exists shop_logos_read on storage.objects;
create policy shop_logos_read on storage.objects for select
  using (bucket_id = 'shop-logos');
