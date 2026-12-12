alter table public.shops
  add column if not exists printers jsonb not null default '[]'::jsonb,
  add column if not exists printer_agent_seen_at timestamptz;

alter table public.orders
  add column if not exists printer_name text;

alter table public.orders
  alter column printer_name drop not null;

alter table public.orders
  drop constraint if exists orders_status_check;

alter table public.orders
  add constraint orders_status_check check (status in (
    'Received','Approved','Printing','Sent to printer','Manual print required','Ready for pickup','Declined'
  ));

drop policy if exists orders_add on public.orders;
create policy orders_add on public.orders for insert to authenticated
  with check (
    customer = auth.uid()
    and status = 'Received'
    and printer_name is null
    and file_path like shop_id::text || '/' || auth.uid()::text || '/%'
    and exists (
      select 1 from public.shops
      where shops.id = orders.shop_id
        and jsonb_array_length(shops.printers) > 0
        and shops.printer_agent_seen_at > now() - interval '2 minutes'
    )
  );

drop policy if exists orders_edit on public.orders;
create policy orders_edit on public.orders for update to authenticated
  using (shop_id in (select id from public.shops where owner = auth.uid()))
  with check (
    shop_id in (select id from public.shops where owner = auth.uid())
    and (
      status <> 'Approved'
      or exists (
        select 1 from public.shops
        where shops.id = orders.shop_id
          and shops.owner = auth.uid()
          and shops.printers @> jsonb_build_array(orders.printer_name)
          and shops.printer_agent_seen_at > now() - interval '2 minutes'
      )
    )
  );
