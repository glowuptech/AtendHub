begin;

create or replace function public.atendhub_inbox_transfer(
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
  if source.transferred_to_id is not null then raise exception 'TRANSFER_CLOSED'; end if;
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
      (organization_id,client_id,connection_id,lead_id,remote_jid,phone,status)
    values (p_org,source.client_id,connection.id,lead.id,source.remote_jid,source.phone,source.status)
    on conflict (connection_id,remote_jid,lead_id) do nothing;
    select * into strict destination from public.atendhub_inbox_conversations
      where connection_id=connection.id and remote_jid=source.remote_jid and lead_id=lead.id for update;
    if (source.status='open' and destination.status<>'open') or destination.transferred_to_id is not null then
      update public.atendhub_inbox_conversations set
        status=case when source.status='open' then 'open' else destination.status end,
        transferred_to_id=null,updated_at=now()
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

create or replace function public.atendhub_inbox_change_episode(p_id uuid,p_action text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  c public.atendhub_inbox_conversations;
  l public.atendhub_leads;
begin
  select * into strict c from public.atendhub_inbox_conversations where id=p_id;
  perform pg_advisory_xact_lock(hashtextextended('atendhub_inbox:'||c.client_id::text||':'||c.phone,0));
  select * into strict c from public.atendhub_inbox_conversations where id=p_id for update;
  select * into strict l from public.atendhub_leads where id=c.lead_id for update;
  if auth.uid() is null or l.owner_id is distinct from auth.uid()
    or not public.atendhub_inbox_can_access(c.organization_id,c.client_id,l.id) then
    raise insufficient_privilege;
  end if;
  if c.transferred_to_id is not null then raise exception 'EPISODE_TRANSFERRED'; end if;
  if p_action not in ('close','resume') then raise exception 'INVALID_ACTION'; end if;
  update public.atendhub_inbox_conversations
    set status=case when p_action='close' then 'closed' else 'open' end,updated_at=now()
    where id=c.id;
  if p_action='resume' and c.status='closed' then
    update public.atendhub_leads set stage='in_progress',updated_at=now()
      where id=l.id and stage='recovery';
  end if;
  return c.id;
end $$;

commit;
