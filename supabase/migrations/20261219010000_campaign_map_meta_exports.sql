create table public.atendhub_campaign_map_meta_exports (
  plan_id uuid not null,
  organization_id uuid not null,
  client_id uuid not null,
  node_id uuid not null,
  account_id text not null check (account_id ~ '^act_[0-9]{1,30}$'),
  payload_key text not null,
  meta_id text check (meta_id ~ '^[0-9]{1,30}$'),
  created_at timestamptz not null default now(),
  primary key (plan_id, node_id),
  foreign key (plan_id, client_id, organization_id)
    references public.atendhub_campaign_plans(id, client_id, organization_id) on delete cascade
);

alter table public.atendhub_campaign_map_meta_exports enable row level security;
revoke all on public.atendhub_campaign_map_meta_exports from public, anon, authenticated;
grant select, insert, update, delete on public.atendhub_campaign_map_meta_exports to service_role;
