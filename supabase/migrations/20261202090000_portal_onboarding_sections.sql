create table public.atendhub_portal_onboarding_sections (
  client_id uuid not null references public.atendhub_clients(id) on delete cascade,
  section text not null,
  answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) between 5 and 7),
  revision integer not null check (revision > 0),
  primary key (client_id, section)
);
alter table public.atendhub_portal_onboarding_sections enable row level security;
revoke all on public.atendhub_portal_onboarding_sections from public, anon, authenticated;
grant select, insert, update on public.atendhub_portal_onboarding_sections to service_role;
grant select on public.atendhub_portal_onboarding_sections to authenticated;
create policy portal_onboarding_staff_review on public.atendhub_portal_onboarding_sections
for select to authenticated using (exists (
  select 1 from public.atendhub_clients c join public.atendhub_team_members m on m.organization_id=c.organization_id
  where c.id=atendhub_portal_onboarding_sections.client_id and m.id=auth.uid() and m.status='active'
    and m.role in ('manager','super_admin') and public.atendhub_has_client_access(c.organization_id,c.id)
));
