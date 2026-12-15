begin;

create table public.atendhub_client_link_pages (
  client_id uuid primary key,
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

alter table public.atendhub_client_link_pages enable row level security;
revoke all on public.atendhub_client_link_pages from public, anon, authenticated;
grant select, insert, update on public.atendhub_client_link_pages to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('client-link-pages', 'client-link-pages', false, 4194304, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

commit;
