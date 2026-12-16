begin;

alter table public.atendhub_leads
  add column disqualified_at timestamptz,
  add column disqualification_reason text;

create function public.atendhub_disqualify_lead(
  p_org uuid, p_lead uuid, p_action text, p_reason text default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  current_lead public.atendhub_leads;
  reason text := nullif(btrim(p_reason),'');
begin
  if auth.uid() is null or not public.atendhub_is_active_member(p_org) then raise insufficient_privilege; end if;
  if p_action is null or p_action not in ('discard','disqualify')
    or char_length(coalesce(reason,''))>500 or (p_action='disqualify' and reason is null)
  then raise exception 'DISQUALIFICATION_INVALID'; end if;

  select * into current_lead from public.atendhub_leads
    where id=p_lead and organization_id=p_org for update;
  if not found or not public.atendhub_has_client_access(p_org,current_lead.client_id) then
    raise insufficient_privilege;
  end if;

  if p_action='discard' then
    if current_lead.owner_id is not null then raise exception 'LEAD_ALREADY_ASSIGNED'; end if;
    if current_lead.disqualified_at is null and current_lead.stage<>'new' then raise exception 'LEAD_NOT_IN_QUEUE'; end if;
  elsif current_lead.owner_id is null
    or not public.atendhub_inbox_can_access(p_org,current_lead.client_id,current_lead.id) then
    raise insufficient_privilege;
  end if;
  if current_lead.disqualified_at is not null then return current_lead.id; end if;

  reason := coalesce(reason,'Descartado na fila antes do atendimento.');
  update public.atendhub_leads set stage='lost',disqualified_at=now(),disqualification_reason=reason,updated_at=now()
    where id=current_lead.id;
  insert into public.atendhub_lead_events (organization_id,lead_id,actor_id,event_type,from_stage,to_stage,metadata)
    values (p_org,current_lead.id,auth.uid(),'stage_changed',current_lead.stage,'lost',jsonb_build_object('action',p_action,'reason',reason));
  return current_lead.id;
end $$;
revoke all on function public.atendhub_disqualify_lead(uuid,uuid,text,text) from public,anon;
grant execute on function public.atendhub_disqualify_lead(uuid,uuid,text,text) to authenticated;

create function public.atendhub_block_disqualified_inbox_send() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.origin='inbox' and new.direction='outbound' and new.status='pending' and exists (
    select 1 from public.atendhub_inbox_conversations c join public.atendhub_leads l on l.id=c.lead_id
    where c.id=new.conversation_id and l.disqualified_at is not null
  ) then raise exception 'LEAD_DISQUALIFIED'; end if;
  return new;
end $$;
revoke all on function public.atendhub_block_disqualified_inbox_send() from public,anon,authenticated;
create trigger atendhub_block_disqualified_inbox_send before insert or update of status on public.atendhub_inbox_messages
for each row execute function public.atendhub_block_disqualified_inbox_send();

create or replace function public.atendhub_reopen_on_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare c public.atendhub_inbox_conversations;
begin
  if tg_op='UPDATE' and old.status in ('received','sent','delivered','read') then return new; end if;
  select * into c from public.atendhub_inbox_conversations where id=new.conversation_id for update;
  if c.status <> 'closed' or c.transferred_to_id is not null or exists (
    select 1 from public.atendhub_leads where id=c.lead_id and disqualified_at is not null
  ) then return new; end if;
  -- The appointment reminder is logged in the history even if the chat is closed.
  if new.direction='outbound' and new.origin='external_device' and exists (
    select 1 from public.atendhub_eve_reminders r
    join public.atendhub_appointments a on a.id=r.appointment_id
    where r.conversation_id=c.id and (r.provider_id=new.provider_message_id or
      (r.first_attempt_at is not null and r.sent_at is null and
       new.body=coalesce(r.outbound_body,public.atendhub_reminder_text(r.starts_at,a.timezone,r.code,r.notification_only))))
  ) then return new; end if;
  if new.occurred_at < date_trunc('second',coalesce((
    select max(e.occurred_at) from public.atendhub_inbox_episode_events e
    where e.conversation_id=c.id and e.status='closed'),c.updated_at)) then return new; end if;
  update public.atendhub_inbox_conversations set status='open',updated_at=now() where id=c.id;
  update public.atendhub_leads set stage='new', owner_id=null,assigned_at=null,claimed_at=null,
    first_response_at=null,queue_entered_at=now(),stage_entered_at=now(),updated_at=now()
  where id=c.lead_id and organization_id=c.organization_id and client_id=c.client_id
    and disqualified_at is null;
  return new;
end $$;


commit;
