create table public.atendhub_paid_media_goals (
  organization_id uuid not null,
  client_id uuid not null,
  month date not null check (extract(day from month) = 1),
  daily_budget numeric(14,2) not null check (daily_budget >= 0),
  leads integer not null check (leads >= 0),
  bookings integer not null check (bookings >= 0),
  primary key (organization_id, client_id, month),
  foreign key (client_id, organization_id) references public.atendhub_clients(id, organization_id) on delete cascade
);
alter table public.atendhub_paid_media_goals enable row level security;
revoke all on public.atendhub_paid_media_goals from public, anon, authenticated;
grant select, insert, update, delete on public.atendhub_paid_media_goals to service_role;
