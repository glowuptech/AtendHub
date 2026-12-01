create table public.atendhub_diagnosis_publications (
  client_id uuid primary key references public.atendhub_clients(id) on delete cascade,
  revision integer not null check (revision > 0),
  published_at timestamptz not null default now(),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 54)
);
alter table public.atendhub_diagnosis_publications enable row level security;
revoke all on public.atendhub_diagnosis_publications from public, anon, authenticated;
grant select, insert, update (items,revision,published_at) on public.atendhub_diagnosis_publications to authenticated;
create policy diagnosis_read on public.atendhub_diagnosis_publications for select to authenticated using (
  exists (select 1 from public.atendhub_clients c where c.id = atendhub_diagnosis_publications.client_id
    and public.atendhub_has_client_access(c.organization_id,c.id))
);
create policy diagnosis_manage on public.atendhub_diagnosis_publications for all to authenticated using (
  exists (select 1 from public.atendhub_clients c join public.atendhub_team_members m on m.organization_id = c.organization_id
    where c.id = atendhub_diagnosis_publications.client_id and public.atendhub_has_client_access(c.organization_id,c.id)
      and m.id = auth.uid() and m.status = 'active' and m.role in ('manager','super_admin'))
);
