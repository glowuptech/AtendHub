create table public.atendhub_portal_access (
  organization_id uuid not null,
  client_id uuid not null,
  email text not null check (email = lower(btrim(email)) and length(email) between 3 and 320),
  primary key (client_id,email),
  foreign key (client_id,organization_id) references public.atendhub_clients(id,organization_id) on delete cascade
);
alter table public.atendhub_portal_access enable row level security;
revoke all on public.atendhub_portal_access from anon, authenticated;
grant select,insert,delete,update on public.atendhub_portal_access to service_role;

create function public.atendhub_portal_attendance(_client uuid,_appointment uuid,_expected text,_attendance text)
returns void language plpgsql security definer set search_path='' as $$
declare ap public.atendhub_appointments;
begin
  select a.* into ap from public.atendhub_appointments a
  where a.client_id=_client and a.id=_appointment and (
    exists (
      select 1 from public.atendhub_portal_access g join auth.users u
        on lower(u.email)=g.email and u.email_confirmed_at is not null
      where u.id=auth.uid() and g.client_id=a.client_id and g.organization_id=a.organization_id
    ) or public.atendhub_calendar_allows(a.organization_id,a.client_id,'edit',a.lead_id,a.created_by_id)
  ) for update;
  if not found then raise exception 'Acesso negado' using errcode='42501'; end if;
  if _attendance is null or _attendance not in ('unknown','present','absent') or ap.status='cancelled' or ap.starts_at>now()
  then raise exception 'Compromisso indisponível'; end if;
  if ap.attendance=_attendance then return; end if;
  if ap.attendance is distinct from _expected then raise exception 'Comparecimento atualizado por outro usuário'; end if;
  update public.atendhub_appointments set attendance=_attendance,updated_at=now() where id=ap.id;
  insert into public.atendhub_appointment_events(organization_id,client_id,appointment_id,event_type,actor_id,from_value,to_value)
    values(ap.organization_id,_client,ap.id,'attendance_changed',auth.uid(),jsonb_build_object('attendance',ap.attendance),jsonb_build_object('attendance',_attendance));
end $$;
revoke all on function public.atendhub_portal_attendance(uuid,uuid,text,text) from public,anon;
grant execute on function public.atendhub_portal_attendance(uuid,uuid,text,text) to authenticated;
