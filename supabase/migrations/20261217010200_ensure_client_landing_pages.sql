-- Restores the table if migration version 20261216010000 recorded the lead-claim function instead.
begin;

create table if not exists public.atendhub_client_landing_pages (
  id uuid primary key,
  client_id uuid not null,
  organization_id uuid not null,
  draft jsonb not null check (jsonb_typeof(draft) = 'object'),
  published jsonb check (published is null or jsonb_typeof(published) = 'object'),
  published_slug text unique,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  foreign key (client_id, organization_id)
    references public.atendhub_clients (id, organization_id) on delete cascade,
  check ((published_slug is null) = (published is null))
);

alter table public.atendhub_client_landing_pages enable row level security;
revoke all on public.atendhub_client_landing_pages from public, anon, authenticated;
grant select, insert, update on public.atendhub_client_landing_pages to service_role;

create index if not exists atendhub_client_landing_pages_organization_id_client_id_updated_idx on public.atendhub_client_landing_pages (organization_id, client_id, updated_at desc);
commit;
