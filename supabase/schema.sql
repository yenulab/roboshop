-- RoboShop schema. Already installed in the dedicated RoboShop project.
create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '',
  price numeric(12,2) not null check (price >= 0),
  icon text not null default '▦',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.shop_settings (
  singleton boolean primary key default true check (singleton),
  store_name text not null default 'Robotics Club Shop',
  currency text not null default 'LKR' check (currency = 'LKR'),
  bank_name text not null default '',
  bank_account_name text not null default '',
  bank_account_number text not null default '',
  bank_branch text not null default '',
  bank_instructions text not null default 'After transferring, submit your order and keep the bank reference.',
  contact_telegram text not null default '',
  shop_open boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.shop_settings(singleton) values(true) on conflict(singleton) do nothing;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique default ('RB-' || upper(substr(encode(gen_random_bytes(8),'hex'),1,16))),
  parent_name text not null check(char_length(parent_name) between 1 and 100),
  student_name text not null check(char_length(student_name) between 1 and 100),
  student_class text not null check(char_length(student_class) between 1 and 40),
  phone text not null check(char_length(phone) between 1 and 30),
  items jsonb not null check(jsonb_typeof(items)='array'),
  total numeric(12,2) not null check(total>=0),
  payment_method text not null check(payment_method in ('pay_at_school','bank_transfer')),
  payment_status text not null default 'unpaid' check(payment_status in ('unpaid','verification_pending','paid','rejected')),
  payment_reference text,
  payment_confirmed_at timestamptz,
  order_status text not null default 'new' check(order_status in ('new','processing','ready','completed','cancelled')),
  internal_note text,
  created_at timestamptz not null default now()
);
create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_payment_status_idx on public.orders(payment_status);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null check(char_length(title) between 1 and 120),
  amount numeric(12,2) not null check(amount>0),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_created_at_idx on public.expenses(created_at desc);
create index if not exists expenses_created_by_idx on public.expenses(created_by);

alter table public.products enable row level security;
alter table public.shop_settings enable row level security;
alter table public.orders enable row level security;
alter table public.expenses enable row level security;

revoke all on table public.products,public.shop_settings,public.orders,public.expenses from anon,authenticated;
grant select on table public.products,public.shop_settings to anon,authenticated;
grant insert,update,delete on table public.products to authenticated;
grant update on table public.shop_settings to authenticated;
grant select on table public.orders,public.expenses to authenticated;
grant delete on table public.orders to authenticated;
grant insert,update,delete on table public.expenses to authenticated;

drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products for select to anon,authenticated
using (is_active or coalesce(((select auth.jwt())->'app_metadata'->>'role'),'') in ('sir','exco','owner'));
drop policy if exists products_staff_manage on public.products;
drop policy if exists products_sir_manage on public.products;
drop policy if exists products_sir_insert on public.products;
drop policy if exists products_sir_update on public.products;
drop policy if exists products_sir_delete on public.products;
drop policy if exists products_staff_insert on public.products;
drop policy if exists products_staff_update on public.products;
drop policy if exists products_staff_delete on public.products;
create policy products_staff_insert on public.products for insert to authenticated
with check ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'));
create policy products_staff_update on public.products for update to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'))
with check ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'));
create policy products_staff_delete on public.products for delete to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'));

drop policy if exists settings_public_read on public.shop_settings;
create policy settings_public_read on public.shop_settings for select to anon,authenticated using(true);
drop policy if exists settings_sir_update on public.shop_settings;
drop policy if exists settings_staff_update on public.shop_settings;
create policy settings_staff_update on public.shop_settings for update to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'))
with check ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'));

drop policy if exists orders_staff_read on public.orders;
create policy orders_staff_read on public.orders for select to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('sir','exco','owner'));
drop policy if exists orders_owner_delete on public.orders;
drop policy if exists orders_staff_delete on public.orders;
create policy orders_staff_delete on public.orders for delete to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('sir','exco','owner') and order_status <> 'completed');

drop policy if exists expenses_staff_read on public.expenses;
create policy expenses_staff_read on public.expenses for select to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'));
drop policy if exists expenses_sir_insert on public.expenses;
drop policy if exists expenses_staff_insert on public.expenses;
drop policy if exists expenses_staff_update on public.expenses;
drop policy if exists expenses_staff_delete on public.expenses;
create policy expenses_staff_insert on public.expenses for insert to authenticated
with check ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner') and created_by=(select auth.uid()));
create policy expenses_staff_update on public.expenses for update to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'))
with check ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'));
create policy expenses_staff_delete on public.expenses for delete to authenticated
using ((select auth.jwt())->'app_metadata'->>'role' in ('exco','owner'));

create or replace function public.place_order(
  p_parent_name text,p_student_name text,p_student_class text,p_phone text,
  p_payment_method text,p_payment_reference text,p_items jsonb
)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_order_id uuid; v_order_code text; v_items jsonb; v_total numeric(12,2);
  v_requested_count integer; v_found_count integer; v_shop_open boolean;
begin
  if nullif(trim(p_parent_name),'') is null or char_length(p_parent_name)>100 then raise exception 'Invalid parent name'; end if;
  if nullif(trim(p_student_name),'') is null or char_length(p_student_name)>100 then raise exception 'Invalid student name'; end if;
  if nullif(trim(p_student_class),'') is null or char_length(p_student_class)>40 then raise exception 'Invalid class'; end if;
  if nullif(trim(p_phone),'') is null or char_length(p_phone)>30 then raise exception 'Invalid contact number'; end if;
  if p_payment_method not in ('pay_at_school','bank_transfer') then raise exception 'Invalid payment method'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>30 then raise exception 'Invalid order items'; end if;
  select shop_open into v_shop_open from public.shop_settings where singleton=true;
  if coalesce(v_shop_open,false)=false then raise exception 'The shop is currently closed'; end if;
  with requested as (
    select (item->>'product_id')::uuid product_id,(item->>'quantity')::integer quantity
    from jsonb_array_elements(p_items) as x(item)
  ), grouped as (
    select product_id,sum(quantity)::integer quantity from requested group by product_id
  )
  select count(*)::integer,count(p.id)::integer,coalesce(sum(p.price*g.quantity),0)::numeric(12,2),
    coalesce(jsonb_agg(jsonb_build_object('product_id',p.id,'name',p.name,'unit_price',p.price,'quantity',g.quantity)),'[]'::jsonb)
  into v_requested_count,v_found_count,v_total,v_items
  from grouped g left join public.products p on p.id=g.product_id and p.is_active=true;
  if v_requested_count<>v_found_count then raise exception 'One or more selected packages are no longer available'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) as x(item)
    where coalesce((item->>'quantity')::integer,0)<1 or coalesce((item->>'quantity')::integer,0)>20)
  then raise exception 'Invalid item quantity'; end if;
  if p_payment_method='bank_transfer' and not exists(
    select 1 from public.shop_settings where singleton=true and bank_account_number<>''
  ) then raise exception 'Bank transfer is not currently available'; end if;
  insert into public.orders(parent_name,student_name,student_class,phone,items,total,payment_method,payment_status,payment_reference)
  values(trim(p_parent_name),trim(p_student_name),trim(p_student_class),trim(p_phone),v_items,v_total,p_payment_method,
    case when p_payment_method='bank_transfer' then 'verification_pending' else 'unpaid' end,
    nullif(trim(coalesce(p_payment_reference,'')),''))
  returning id,order_code into v_order_id,v_order_code;
  return jsonb_build_object('id',v_order_id,'order_code',v_order_code,'total',v_total);
end;
$$;
revoke all on function public.place_order(text,text,text,text,text,text,jsonb) from public;
grant execute on function public.place_order(text,text,text,text,text,text,jsonb) to anon,authenticated;

create or replace function public.sir_update_order(
  p_order_id uuid,p_payment_status text default null,p_order_status text default null,p_internal_note text default null
)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if coalesce((select auth.jwt()->'app_metadata'->>'role'),'') not in ('sir','owner') then raise exception 'TIC or Owner/Admin role required'; end if;
  if p_payment_status is not null and p_payment_status not in ('unpaid','verification_pending','paid','rejected') then raise exception 'Invalid payment status'; end if;
  if p_order_status is not null and p_order_status not in ('new','processing','ready','completed','cancelled') then raise exception 'Invalid order status'; end if;
  update public.orders set payment_status=coalesce(p_payment_status,payment_status),
    payment_confirmed_at=case when p_payment_status='paid' then now() when p_payment_status in ('rejected','unpaid','verification_pending') then null else payment_confirmed_at end,
    order_status=coalesce(p_order_status,order_status),internal_note=coalesce(p_internal_note,internal_note)
  where id=p_order_id;
  if not found then raise exception 'Order not found'; end if;
end;
$$;
revoke all on function public.sir_update_order(uuid,text,text,text) from public;
grant execute on function public.sir_update_order(uuid,text,text,text) to authenticated;
revoke execute on function public.sir_update_order(uuid,text,text,text) from anon;

create or replace function public.exco_update_order_status(p_order_id uuid,p_order_status text)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if coalesce((select auth.jwt()->'app_metadata'->>'role'),'') not in ('exco','owner') then raise exception 'EXCO or Owner/Admin role required'; end if;
  if p_order_status not in ('new','processing','ready','completed','cancelled') then raise exception 'Invalid order status'; end if;
  update public.orders set order_status=p_order_status where id=p_order_id;
  if not found then raise exception 'Order not found'; end if;
end;
$$;
revoke all on function public.exco_update_order_status(uuid,text) from public;
grant execute on function public.exco_update_order_status(uuid,text) to authenticated;
revoke execute on function public.exco_update_order_status(uuid,text) from anon;

insert into public.products(name,description,price,icon,is_active)
select 'Example package — edit before publishing',
'This is a placeholder. Sir should replace the name, description and price before making it visible.',
0,'▦',false
where not exists(select 1 from public.products);

-- Shared EXCO team account setup metadata. The setup code hash is never readable by browsers.
create table if not exists public.staff_access (
  singleton boolean primary key default true check (singleton),
  exco_email text not null default '',
  activation_code_hash text,
  activation_expires_at timestamptz,
  activated_at timestamptz,
  activation_attempts integer not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.staff_access(singleton) values(true) on conflict(singleton) do nothing;
alter table public.staff_access enable row level security;
revoke all on public.staff_access from anon, authenticated;
grant select, update on public.staff_access to authenticated;
drop policy if exists staff_access_sir_select on public.staff_access;
create policy staff_access_sir_select on public.staff_access for select to authenticated
using (((select auth.jwt())->'app_metadata'->>'role')='sir');
drop policy if exists staff_access_sir_update on public.staff_access;
create policy staff_access_sir_update on public.staff_access for update to authenticated
using (((select auth.jwt())->'app_metadata'->>'role')='sir')
with check (((select auth.jwt())->'app_metadata'->>'role')='sir');

-- Private rate-limit records used only by the order-status Edge Function.
create table if not exists public.order_tracking_rate_limits (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  blocked_until timestamptz
);
alter table public.order_tracking_rate_limits enable row level security;
revoke all on public.order_tracking_rate_limits from anon, authenticated;
grant all on public.order_tracking_rate_limits to service_role;
