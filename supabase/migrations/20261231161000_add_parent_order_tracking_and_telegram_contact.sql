alter table public.shop_settings
  add column if not exists contact_telegram text not null default '';

alter table public.orders
  alter column order_code set default ('RB-' || upper(substr(encode(gen_random_bytes(8),'hex'),1,16)));

create table if not exists public.order_tracking_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  blocked_until timestamptz
);
alter table public.order_tracking_rate_limits enable row level security;
revoke all on public.order_tracking_rate_limits from anon, authenticated;
grant all on public.order_tracking_rate_limits to service_role;
