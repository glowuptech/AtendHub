begin;

alter table public.atendhub_inbox_conversations
  add column transferred_to_id uuid references public.atendhub_inbox_conversations(id) on delete set null;

create function public.atendhub_inbox_transfer(
  p_org uuid, p_id uuid, p_owner uuid default null, p_connection uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  source public.atendhub_inbox_conversations;
  lead public.atendhub_leads;
  destination public.atendhub_inbox_conversations;
  connection public.atendhub_whatsapp_connections;
  owners jsonb;
  connections jsonb;
begin
  select * into source from public.atendhub_inbox_conversations
    where id=p_id and organization_id=p_org;
  if not found or not public.atendhub_inbox_can_access(p_org,source.client_id,source.lead_id) then
    raise insufficient_privilege;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'name',m.display_name) order by m.display_name,m.id),'[]'::jsonb)
  into owners from public.atendhub_team_members m
  where m.organization_id=p_org and m.status='active' and (
    m.role='super_admin' or m.client_access_mode='all' or exists (
      select 1 from public.atendhub_team_client_access a
      where a.team_member_id=m.id and a.organization_id=p_org and a.client_id=source.client_id
    )
  );

  if p_owner is null and p_connection is null then
    select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'phone',w.phone) order by w.name,w.id),'[]'::jsonb)
    into connections from public.atendhub_whatsapp_connections w
    where w.organization_id=p_org and w.client_id=source.client_id and w.status='connected'
      and w.phone<>source.phone;
    return jsonb_build_object('owners',owners,'connections',connections);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('atendhub_inbox:'||source.client_id::text||':'||source.phone,0));
  select * into strict source from public.atendhub_inbox_conversations where id=p_id and organization_id=p_org for update;
  select * into strict lead from public.atendhub_leads
    where id=source.lead_id and organization_id=p_org and client_id=source.client_id for update;
  if not public.atendhub_inbox_can_access(p_org,source.client_id,lead.id) then raise insufficient_privilege; end if;
  if source.status<>'open' or source.transferred_to_id is not null then raise exception 'TRANSFER_CLOSED'; end if;
  if p_owner is not null and not owners @> jsonb_build_array(jsonb_build_object('id',p_owner)) then
    raise exception 'TRANSFER_OWNER_UNAVAILABLE';
  end if;

  if p_connection is not null and p_connection<>source.connection_id then
    select * into connection from public.atendhub_whatsapp_connections
    where id=p_connection and organization_id=p_org and client_id=source.client_id
      and status='connected' and phone<>source.phone;
    if not found then raise exception 'TRANSFER_CONNECTION_UNAVAILABLE'; end if;
    if exists (
      select 1 from public.atendhub_inbox_conversations c
      where c.connection_id=connection.id and c.remote_jid=source.remote_jid
        and c.lead_id<>lead.id and c.status='open'
    ) then raise exception 'TRANSFER_LEAD_CONFLICT'; end if;
    if exists (
      select 1 from public.atendhub_inbox_messages m where m.conversation_id=source.id
        and m.direction='outbound' and m.status='pending'
    ) then raise exception 'TRANSFER_PENDING_SEND'; end if;
    insert into public.atendhub_inbox_conversations
      (organization_id,client_id,connection_id,lead_id,remote_jid,phone)
    values (p_org,source.client_id,connection.id,lead.id,source.remote_jid,source.phone)
    on conflict (connection_id,remote_jid,lead_id) do nothing;
    select * into strict destination from public.atendhub_inbox_conversations
      where connection_id=connection.id and remote_jid=source.remote_jid and lead_id=lead.id for update;
    if destination.status<>'open' or destination.transferred_to_id is not null then
      update public.atendhub_inbox_conversations set status='open',transferred_to_id=null,updated_at=now()
        where id=destination.id;
    end if;
    update public.atendhub_inbox_conversations set status='closed',transferred_to_id=destination.id,updated_at=now()
      where id=source.id;
  end if;

  if p_owner is not null and p_owner is distinct from lead.owner_id then
    update public.atendhub_leads set owner_id=p_owner,assigned_at=now(),claimed_at=now(),updated_at=now()
      where id=lead.id;
  end if;
  return jsonb_build_object('id',coalesce(destination.id,source.id));
end $$;
revoke all on function public.atendhub_inbox_transfer(uuid,uuid,uuid,uuid) from public,anon;
grant execute on function public.atendhub_inbox_transfer(uuid,uuid,uuid,uuid) to authenticated;

create or replace function public.atendhub_reopen_on_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare c public.atendhub_inbox_conversations;
begin
  if tg_op='UPDATE' and old.status in ('received','sent','delivered','read') then return new; end if;
  select * into c from public.atendhub_inbox_conversations where id=new.conversation_id for update;
  if c.status <> 'closed' or c.transferred_to_id is not null then return new; end if;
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
  where id=c.lead_id and organization_id=c.organization_id and client_id=c.client_id;
  return new;
end $$;

create function public.atendhub_block_transferred_inbox_send() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.origin='inbox' and new.direction='outbound' and new.status='pending' and exists (
    select 1 from public.atendhub_inbox_conversations where id=new.conversation_id and transferred_to_id is not null
  ) then raise exception 'TRANSFER_CLOSED'; end if;
  return new;
end $$;
revoke all on function public.atendhub_block_transferred_inbox_send() from public,anon,authenticated;
create trigger atendhub_block_transferred_inbox_send before insert or update of status on public.atendhub_inbox_messages
for each row execute function public.atendhub_block_transferred_inbox_send();

commit;
