create table if not exists public.players (
  pdga_number text primary key,
  slug text not null unique,
  user_id uuid unique,
  email text,
  has_profile boolean not null default false,
  complete boolean not null default false,
  socials_searched boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists players_slug_idx on public.players (slug);
create index if not exists players_has_profile_idx on public.players (has_profile);
create index if not exists players_email_idx on public.players (email);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  player_id text not null,
  player_slug text not null,
  player_name text not null,
  user_id uuid,
  name text not null,
  email text not null,
  organization text not null default '',
  offer_type text not null default 'general',
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists inquiries_user_id_idx on public.inquiries (user_id);
create index if not exists inquiries_player_slug_idx on public.inquiries (player_slug);

alter table public.players enable row level security;
alter table public.inquiries enable row level security;

grant select, insert, update, delete on public.players to service_role;
grant select, insert, update, delete on public.inquiries to service_role;

create table if not exists public.scraper_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued',
  message text not null default '',
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scraper_jobs_status_created_idx on public.scraper_jobs (status, created_at);

alter table public.scraper_jobs enable row level security;

grant select, insert, update, delete on public.scraper_jobs to service_role;
