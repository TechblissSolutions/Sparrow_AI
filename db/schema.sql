create table if not exists clients (
  id serial primary key,
  name text not null,
  website text not null default '',
  timezone text not null default 'Asia/Kolkata',
  profile jsonb not null default '{}',
  keywords jsonb not null default '[]',
  trends jsonb not null default '[]',
  strategy jsonb not null default '{}',
  brand jsonb not null default '{}',
  ghl_location_id text not null default '',
  ghl_token_enc text not null default '',
  ghl_user_id text not null default '',
  ghl_calendar_id text not null default '',
  connect_url text not null default '',
  wp_url text not null default '',
  wp_user text not null default '',
  wp_pass_enc text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists users (
  id serial primary key,
  email text not null unique,
  name text not null default '',
  password_hash text not null,
  role text not null check (role in ('admin','client')),
  client_id int references clients(id) on delete cascade,
  failed_logins int not null default 0,
  locked_until timestamptz,
  check (role = 'admin' or client_id is not null)
);
create table if not exists accounts (
  id serial primary key,
  client_id int not null references clients(id) on delete cascade,
  external_id text not null,
  platform text not null,
  name text not null default '',
  account_type text not null default '',
  owner_type text not null default 'unknown' check (owner_type in ('company','cxo','employee','unknown')),
  owner_title text not null default '',
  past_posts jsonb not null default '[]',
  voice jsonb not null default '{}',
  active boolean not null default true,
  unique (client_id, external_id)
);
create table if not exists posts (
  id serial primary key,
  client_id int not null references clients(id) on delete cascade,
  account_id int references accounts(id) on delete set null,
  channel text not null,
  scheduled_at timestamptz not null,
  topic text not null,
  angle text not null default '',
  keywords jsonb not null default '[]',
  status text not null default 'planned'
    check (status in ('planned','review','changes','approved','scheduling','scheduled','failed')),
  selected_version_id int,
  client_note text not null default '',
  external_id text not null default '',
  calendar_event_id text not null default '',
  external_url text not null default '',
  error text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists media (
  id uuid primary key default gen_random_uuid(),
  client_id int not null references clients(id) on delete cascade,
  mime text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);
create table if not exists versions (
  id serial primary key,
  post_id int not null references posts(id) on delete cascade,
  label text not null,
  content jsonb not null,
  flags jsonb not null default '[]',
  media_id uuid references media(id) on delete set null
);
create table if not exists packs (
  id serial primary key,
  client_id int not null references clients(id) on delete cascade,
  kind text not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- v2
alter table clients add column if not exists dna jsonb not null default '{}';
create table if not exists creatives (
  id serial primary key,
  client_id int not null references clients(id) on delete cascade,
  kind text not null check (kind in ('ad','social','email')),
  content jsonb not null,
  media_id uuid references media(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists chats (
  id serial primary key,
  client_id int not null references clients(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  body text not null,
  ideas jsonb not null default '[]',
  created_at timestamptz not null default now()
);

-- v3: self-serve (DIY) workspaces, credits, plans, direct social connections
alter table clients add column if not exists mode text not null default 'agency' check (mode in ('agency','diy'));
alter table clients add column if not exists credits int not null default 0;
alter table clients add column if not exists plan_id int;
alter table clients add column if not exists sub_id text not null default '';
alter table clients add column if not exists sub_status text not null default 'none';
alter table accounts add column if not exists provider text not null default 'ghl';
alter table accounts add column if not exists token_enc text not null default '';
alter table accounts add column if not exists token_expires timestamptz;
alter table posts add column if not exists claimed_at timestamptz;
create table if not exists plans (
  id serial primary key,
  name text not null,
  price_inr int not null check (price_inr > 0),
  credits int not null check (credits > 0),
  razorpay_plan_id text not null,
  active boolean not null default true
);
create table if not exists ledger (
  id serial primary key,
  client_id int not null references clients(id) on delete cascade,
  delta int not null,
  reason text not null,
  ref text unique,
  created_at timestamptz not null default now()
);
create table if not exists settings (key text primary key, value jsonb not null);
