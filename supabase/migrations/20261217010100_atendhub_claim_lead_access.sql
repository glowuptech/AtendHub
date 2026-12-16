begin;

create or replace function public.atendhub_claim_lead(_organization_id uuid, _lead_id uuid)
returns public.atendhub_leads
language plpgsql
security definer
set search_path = ''
as $function$
declare
  claimed public.atendhub_leads;
  target_client_id uuid;
begin
  if auth.uid() is null
    or not public.atendhub_has_lead_permission(_organization_id, 'leads.claim') then
    raise exception using errcode = '42501', message = 'LEAD_CLAIM_FORBIDDEN';
  end if;

  select l.client_id
    into target_client_id
    from public.atendhub_leads l
    where l.id = _lead_id
      and l.organization_id = _organization_id
    for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'LEAD_ALREADY_CLAIMED';
  end if;

  if not public.atendhub_has_client_access(_organization_id, target_client_id) then
    raise exception using errcode = '42501', message = 'LEAD_CLAIM_FORBIDDEN';
  end if;

  update public.atendhub_leads
    set owner_id = auth.uid(),
        assigned_at = now(),
        claimed_at = now(),
        stage = 'in_progress',
        updated_at = now()
    where id = _lead_id
      and organization_id = _organization_id
      and owner_id is null
      and stage = 'new'
    returning * into claimed;

  if claimed.id is null then
    raise exception using errcode = 'P0001', message = 'LEAD_ALREADY_CLAIMED';
  end if;

  insert into public.atendhub_lead_events (
    organization_id,
    lead_id,
    actor_id,
    event_type,
    from_stage,
    to_stage,
    to_owner_id
  ) values (
    _organization_id,
    claimed.id,
    auth.uid(),
    'assigned',
    'new',
    'in_progress',
    auth.uid()
  );

  return claimed;
end;
$function$;

commit;
