begin;

create table public.atendhub_form_attempt_keys (
  form_id uuid not null references public.atendhub_forms(id) on delete cascade,
  attempt_key text not null,
  lead_id uuid not null references public.atendhub_leads(id) on delete cascade,
  primary key (form_id, attempt_key)
);
alter table public.atendhub_form_attempt_keys enable row level security;
revoke all on public.atendhub_form_attempt_keys from public,anon,authenticated;
grant select,insert on public.atendhub_form_attempt_keys to service_role;

create function public.atendhub_form_contact_key(p_name text,p_phone text,p_email text)
returns text language sql immutable set search_path='' as $$
  select case
    when nullif(btrim(p_name),'') is not null and nullif(regexp_replace(coalesce(p_phone,''),'\D','','g'),'') is not null
      then 'phone:'||regexp_replace(p_phone,'\D','','g')||':'||lower(regexp_replace(btrim(p_name),'\s+',' ','g'))
    when nullif(btrim(p_email),'') is not null then 'email:'||lower(btrim(p_email))
  end;
$$;

create index atendhub_leads_form_contact_idx
on public.atendhub_leads (form_id,form_version_id,public.atendhub_form_contact_key(name,phone,email))
where created_by_id is null and origin_submission_id is not null and idempotency_key is not null;

create function public.atendhub_find_form_attempt(p_form uuid,p_version uuid,p_key text,p_contacts jsonb)
returns uuid language plpgsql set search_path=public,pg_temp as $$
declare
  result uuid;
  identity_key text := atendhub_form_contact_key(p_contacts->>'name',p_contacts->>'phone',p_contacts->>'email');
begin
  -- Checkpoint, partial submission and recovery serialize first by the attempt key.
  perform pg_advisory_xact_lock(hashtextextended(p_form::text||':'||p_key,0));
  select coalesce(
    (select lead_id from atendhub_form_attempt_keys where form_id=p_form and attempt_key=p_key),
    (select id from atendhub_leads where form_id=p_form and idempotency_key=p_key)
  ) into result;
  if result is not null or identity_key is null then return result; end if;

  -- Another tab or browser can send a different attempt key for the same contact.
  perform pg_advisory_xact_lock(hashtextextended('atendhub-form-contact:'||p_form::text||':'||p_version::text||':'||identity_key,0));
  select l.id into result from atendhub_leads l
  where l.form_id=p_form and l.form_version_id=p_version and l.created_by_id is null
    and l.origin_submission_id is not null and l.idempotency_key is not null
    and coalesce(l.form_progress_at,l.original_captured_at,l.created_at)>=now()-interval '24 hours'
    and atendhub_form_contact_key(l.name,l.phone,l.email)=identity_key
  order by (l.capture_status='completed') desc, l.created_at, l.id limit 1;
  return result;
end $$;
revoke all on function public.atendhub_form_contact_key(text,text,text),public.atendhub_find_form_attempt(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.atendhub_form_contact_key(text,text,text),public.atendhub_find_form_attempt(uuid,uuid,text,jsonb) to service_role;

create or replace function public.atendhub_capture_form_answers(
  p_form uuid, p_version uuid, p_key text, p_contacts jsonb, p_responses jsonb, p_complete boolean
) returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  f public.atendhub_forms%rowtype;
  l public.atendhub_leads%rowtype;
  values_json jsonb;
  capture_state public.atendhub_leads.capture_status%type;
  contact_name text;
  existing_id uuid;
  next_action_text text;
begin
  select * into strict f from public.atendhub_forms
    where id = p_form and active_version_id = p_version and status = 'demo' for share;
  existing_id := public.atendhub_find_form_attempt(f.id,p_version,p_key,p_contacts);
  select * into l from public.atendhub_leads where id=existing_id and form_id=f.id for update;
  if l.id is not null and l.form_version_id is distinct from p_version then raise serialization_failure; end if;
  if l.id is not null then
    insert into public.atendhub_form_attempt_keys values (f.id,p_key,l.id) on conflict do nothing;
    delete from public.atendhub_pending_form_contacts where form_id=f.id and submission_key=p_key;
  end if;
  if l.capture_status = 'completed' then return l.id; end if;
  select coalesce(jsonb_agg(jsonb_build_object('question_id', r->'question_id', 'value', r->'value')), '[]')
    into values_json from jsonb_array_elements(p_responses) r;
  capture_state := case when p_complete then 'completed' else 'in_progress' end;
  next_action_text := case when p_complete then 'Iniciar atendimento' else 'Aguardando conclusão do formulário' end;
  contact_name := coalesce(nullif(p_contacts->>'name',''), nullif(p_contacts->>'email',''), nullif(p_contacts->>'phone',''), 'Contato sem identificação');
  if l.id is null then
    insert into public.atendhub_leads (organization_id,client_id,professional_id,name,phone,email,source,
      capture_status,stage,form_id,form_version_id,origin_submission_id,field_values,idempotency_key,original_captured_at,next_action)
    values (f.organization_id,f.client_id,f.doctor_id,contact_name,p_contacts->>'phone',p_contacts->>'email',f.name,
      capture_state,'new',f.id,p_version,gen_random_uuid(),values_json,p_key,now(),next_action_text) returning * into l;
  elsif not p_complete
    and jsonb_array_length(coalesce(l.field_values,'[]'::jsonb))>jsonb_array_length(values_json) then
    update public.atendhub_leads set capture_status='in_progress',form_progress_at=now() where id=l.id;
    return l.id;
  else
    update public.atendhub_leads set name = contact_name, phone = p_contacts->>'phone', email = p_contacts->>'email',
      capture_status = capture_state, field_values = values_json, next_action = next_action_text where id = l.id;
  end if;
  delete from public.atendhub_lead_responses old where old.lead_id = l.id and old.form_version_id = p_version
    and not exists (select from jsonb_array_elements(p_responses) r where r->>'question_id' = old.question_id::text);
  insert into public.atendhub_lead_responses (organization_id,client_id,lead_id,form_id,form_version_id,question_id,question_snapshot,value)
    select f.organization_id,f.client_id,l.id,f.id,p_version,(r->>'question_id')::uuid,r->'question_snapshot',r->'value'
    from jsonb_array_elements(p_responses) r
    on conflict (lead_id,question_id) do update set value = excluded.value, question_snapshot = excluded.question_snapshot;
  return l.id;
end;
$$;

create or replace function public.atendhub_recover_incomplete_forms() returns integer
language plpgsql set search_path=public,pg_temp as $$
declare c record; pending atendhub_pending_form_contacts; lead uuid; inserted integer:=0; changed integer;
begin
  -- Legacy submissions already have a CRM identity. Keep assignment, stage and answers.
  with due as (
    select l.id from atendhub_leads l join atendhub_form_versions v on v.id=l.form_version_id and v.form_id=l.form_id
    where l.capture_status='in_progress' and l.idempotency_key is not null and l.created_by_id is null
      and l.origin_submission_id is not null and v.state='snapshot'
      and v.definition #>> '{version,settings,contactPosition}'='start'
      and nullif(trim(l.name),'') is not null and nullif(trim(l.phone),'') is not null
      and coalesce(l.form_progress_at,l.updated_at,l.original_captured_at,l.created_at)+atendhub_form_idle_timeout(v.definition)<=now()
    order by l.id limit 1000 for update of l skip locked
  )
  update atendhub_leads l set capture_status='incomplete',next_action=case when l.next_action='Aguardando conclusão do formulário'
    then 'Retomar cadastro incompleto' else l.next_action end from due where l.id=due.id;
  get diagnostics changed=row_count;

  for c in select p.form_id,p.submission_key from atendhub_pending_form_contacts p join atendhub_form_versions v on v.id=p.version_id
    where p.last_seen+atendhub_form_idle_timeout(v.definition)<=now() order by p.last_seen limit 500 loop
    -- Match the lock order of the normal submission path and recheck after acquiring it.
    if not pg_try_advisory_xact_lock(hashtextextended(c.form_id::text||':'||c.submission_key,0)) then continue; end if;
    select p.* into pending from atendhub_pending_form_contacts p join atendhub_form_versions v on v.id=p.version_id
      where p.form_id=c.form_id and p.submission_key=c.submission_key
        and p.last_seen+atendhub_form_idle_timeout(v.definition)<=now() for update of p;
    if not found then continue; end if;
    lead:=atendhub_find_form_attempt(pending.form_id,pending.version_id,pending.submission_key,
      jsonb_build_object('name',pending.contact_name,'phone',pending.phone));
    if lead is not null then
      insert into atendhub_form_attempt_keys values (pending.form_id,pending.submission_key,lead) on conflict do nothing;
      delete from atendhub_pending_form_contacts where form_id=c.form_id and submission_key=c.submission_key;
      continue;
    end if;
    insert into atendhub_leads(organization_id,client_id,professional_id,name,phone,email,source,capture_status,stage,
      form_id,form_version_id,origin_submission_id,field_values,idempotency_key,original_captured_at,next_action)
      select f.organization_id,f.client_id,f.doctor_id,p.contact_name,p.phone,'',f.name,'incomplete','new',
        f.id,v.id,gen_random_uuid(),'[]'::jsonb,p.submission_key,p.first_seen,'Retomar cadastro incompleto'
      from atendhub_pending_form_contacts p join atendhub_forms f on f.id=p.form_id
      join atendhub_form_versions v on v.id=p.version_id and v.form_id=f.id
      where p.form_id=c.form_id and p.submission_key=c.submission_key
        and p.last_seen+atendhub_form_idle_timeout(v.definition)<=now()
      on conflict(form_id,idempotency_key) where idempotency_key is not null do nothing;
    if found then inserted:=inserted+1; end if;
  end loop;
  return changed+inserted;
end $$;

commit;
