const SCHEMA_SQL = `
create table if not exists public.users (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  password_hash text not null,
  full_name text,
  email_verified boolean default false,
  is_restricted boolean default false,
  created_at timestamptz default now(),
  last_login timestamptz
);

create table if not exists public.admins (
  id uuid default gen_random_uuid() primary key,
  username text unique not null,
  password_hash text not null,
  created_at timestamptz default now()
);

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null
);

create table if not exists public.shipments (
  id uuid default gen_random_uuid() primary key,
  tracking_id text unique not null,
  user_id uuid references public.users(id) on delete set null,
  status text not null default 'created',
  service_tier text,
  estimated_delivery text,
  route text,
  origin text,
  origin_address text,
  sender_name text,
  sender_location text,
  destination text,
  destination_address text,
  weight numeric(8,2),
  recipient_name text,
  recipient_email text,
  recipient_phone text,
  package_type text,
  declared_value numeric(12,2),
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.shipments add column if not exists origin_address text;
alter table public.shipments add column if not exists destination_address text;
alter table public.shipments add column if not exists sender_name text;
alter table public.shipments add column if not exists sender_location text;
alter table public.shipments add column if not exists recipient_name text;
alter table public.shipments add column if not exists recipient_email text;
alter table public.shipments add column if not exists recipient_phone text;
alter table public.shipments add column if not exists package_type text;
alter table public.shipments add column if not exists declared_value numeric(12,2);
alter table public.shipments add column if not exists notes text;

create index if not exists idx_shipments_user_id on public.shipments(user_id);
create index if not exists idx_shipments_status on public.shipments(status);

create table if not exists public.shipment_events (
  id uuid default gen_random_uuid() primary key,
  shipment_id uuid references public.shipments(id) on delete cascade,
  status text not null,
  time_text text,
  description text,
  occurred_at timestamptz default now()
);

create index if not exists idx_shipment_events_shipment on public.shipment_events(shipment_id);

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;

notify pgrst, 'reload schema';
`;

module.exports = { SCHEMA_SQL };
