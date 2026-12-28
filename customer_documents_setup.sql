alter table public.orders
  add column if not exists print_items jsonb not null default '[]'::jsonb,
  add column if not exists estimated_total numeric(12,2) not null default 0;
