-- The shop's database, for a Supabase project. Paste all of this into Supabase's SQL editor and press Run.
-- Running it again changes nothing and loses nothing.
--
-- Three tables: customers (who has signed in with Google), orders (one row for each order) and order_events (when an order's
-- status changed, written by the database itself). Amounts are in rupees. Only the shop's server can reach any of it.

-- What can be chosen in an order's status column
do $$
begin
  create type public.order_status as enum (
    'payment_started',   -- the payment window was opened and nothing has been paid. The customer never sees these
    'pre_ordered',       -- the deposit is paid
    'balance_due',       -- the link for the rest of the price has been sent
    'confirmed',         -- paid in full, or cash on delivery
    'dispatched',
    'delivered',
    'cancelled',
    'refunded'
  );
exception when duplicate_object then null;   -- it is there already
end
$$;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  google_id text not null unique,
  email text not null,
  name text not null default '',
  phone text,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key,
  status public.order_status not null default 'payment_started',
  name text,
  phone text,
  email text,
  address text,
  city text,
  state text,
  pin text,
  items text,
  quantity integer,
  total numeric(10,2) not null default 0,
  amount_paid numeric(10,2) not null default 0,
  balance numeric(10,2) not null default 0,
  payment_method text,
  paid_at timestamptz,
  balance_link text,
  courier text,
  tracking_number text,
  tracking_url text,
  private_notes text,
  customer_id uuid references public.customers (id) on delete set null,
  razorpay_order_id text unique,
  razorpay_payment_id text,
  test boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_events (
  id bigint generated always as identity primary key,
  order_id text not null references public.orders (id) on delete cascade,
  status public.order_status not null,
  at timestamptz not null default now()
);

-- Shown next to the columns in the table editor
comment on column public.orders.status is 'What the customer sees. Change it by hand as the order moves on.';
comment on column public.orders.total is 'Rupees, for the whole order';
comment on column public.orders.amount_paid is 'Rupees paid so far';
comment on column public.orders.balance is 'Rupees still to pay';
comment on column public.orders.balance_link is 'Payment link for the balance. Starts with https://';
comment on column public.orders.tracking_url is 'The courier''s tracking page. Starts with https://';
comment on column public.orders.private_notes is 'For you only: never shown to the customer';
comment on column public.orders.test is 'Made with Razorpay''s test keys: not a real order';

create index if not exists orders_customer_id_idx on public.orders (customer_id);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_at_idx on public.orders (created_at);
create index if not exists orders_email_idx on public.orders (lower(email));
create index if not exists order_events_order_id_idx on public.order_events (order_id);

-- Before an order is saved: the time of the change
create or replace function public.orders_before_save() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- After it is saved: a line in order_events when it is new or its status has changed, whoever changed it. An order that is added late
-- keeps its own times: when it was made, and when it was paid.
create or replace function public.orders_after_save() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_events (order_id, status, at)
    values (new.id, new.status, new.created_at);
  elsif new.status is distinct from old.status then
    insert into public.order_events (order_id, status, at)
    values (new.id, new.status, case when old.status = 'payment_started' then coalesce(new.paid_at, now()) else now() end);
  end if;
  return null;
end
$$;

create or replace trigger orders_before_save before insert or update on public.orders
  for each row execute function public.orders_before_save();
create or replace trigger orders_after_save after insert or update on public.orders
  for each row execute function public.orders_after_save();

-- Nobody but the server's key gets in. Row level security without any policy shuts out the public keys, and they are given no rights either.
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;

revoke all on table public.customers, public.orders, public.order_events from public, anon, authenticated;
revoke all on function public.orders_before_save(), public.orders_after_save() from public, anon, authenticated;

-- New Supabase projects give the server's key (service_role) no rights to a new table until they are written down
grant select, insert, update on table public.customers, public.orders to service_role;
grant select, insert on table public.order_events to service_role;

-- Tells the REST API that there are new tables
notify pgrst, 'reload schema';
