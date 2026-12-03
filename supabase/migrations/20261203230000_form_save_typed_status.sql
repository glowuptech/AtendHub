-- Keep the published snapshot and its public slug available while an editor saves a draft.
create or replace function public.atendhub_save_form_version(
  p_org uuid, p_client uuid, p_form uuid, p_create boolean, p_details jsonb,
  p_version jsonb, p_fields jsonb, p_publish boolean, p_expected_update timestamptz
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  f public.atendhub_forms%rowtype;
  v public.atendhub_form_versions%rowtype;
  version_id uuid := (p_version->>'id')::uuid;
  version_number integer := (p_version->>'number')::integer;
  next_status public.atendhub_forms.status%type;
  version_state public.atendhub_form_versions.state%type;
  definition_json jsonb;
  assets jsonb;
begin
  if not exists (select 1 from public.atendhub_team_members where id = auth.uid() and organization_id = p_org and status = 'active')
     or not exists (select 1 from public.atendhub_clients where id = p_client and organization_id = p_org)
  then raise insufficient_privilege; end if;
  if p_create then
    insert into public.atendhub_forms (id, organization_id, client_id, doctor_id, name, description, slug, status)
      values (p_form, p_org, p_client, (p_details->>'doctorId')::uuid, p_details->>'name',
        coalesce(p_details->>'description',''), p_details->>'slug', 'draft');
  end if;
  select * into strict f from public.atendhub_forms where id = p_form and client_id = p_client and organization_id = p_org for update;
  if f.status = 'archived' or (p_expected_update is not null and f.updated_at <> p_expected_update) then
    raise serialization_failure;
  end if;
  select * into v from public.atendhub_form_versions where form_id = p_form order by number desc limit 1;
  if v.id is null and version_number <> 1 or
     v.state = 'draft' and (v.id <> version_id or v.number <> version_number) or
     v.state = 'snapshot' and (v.id = version_id or version_number <> v.number + 1)
  then raise serialization_failure; end if;
  version_state := case when p_publish then 'snapshot' else 'draft' end;
  definition_json := jsonb_build_object('version', p_version || jsonb_build_object(
    'formId', p_form, 'clientId', p_client, 'organizationId', p_org, 'state', version_state),
    'fields', p_fields, 'details', p_details);
  select coalesce(jsonb_agg(jsonb_build_object('id', opt->>'id','imageUrl',opt->>'imageUrl','alt',opt->>'alt')), '[]')
    into assets from jsonb_array_elements(p_fields) field, jsonb_array_elements(field->'options') opt
    where coalesce(opt->>'imageUrl','') <> '';
  if v.state = 'draft' then
    update public.atendhub_form_versions set state = version_state, definition = definition_json,
      paths = p_version->'paths', choice_assets = assets where id = v.id and state = 'draft';
    if not found then raise serialization_failure; end if;
  else
    insert into public.atendhub_form_versions (id, form_id, organization_id, client_id, number, state, definition, paths, choice_assets, created_by_id)
    values (version_id, p_form, p_org, p_client, version_number, version_state, definition_json, p_version->'paths', assets, auth.uid());
  end if;
  if p_publish or f.status <> 'demo' then
    next_status := case when p_publish then 'demo' else 'draft' end;
    update public.atendhub_forms set name = p_details->>'name', slug = p_details->>'slug',
      description = coalesce(p_details->>'description',''), doctor_id = (p_details->>'doctorId')::uuid,
      active_version_id = version_id, status = next_status,
      updated_at = clock_timestamp() where id = p_form returning * into strict f;
  else
    update public.atendhub_forms set updated_at = clock_timestamp() where id = p_form returning * into strict f;
  end if;
  return jsonb_build_object('form', to_jsonb(f), 'versions', (select jsonb_agg(to_jsonb(ver) order by number)
    from public.atendhub_form_versions ver where form_id = p_form));
end;
$$;
revoke all on function public.atendhub_save_form_version(uuid,uuid,uuid,boolean,jsonb,jsonb,jsonb,boolean,timestamptz) from public, anon;
grant execute on function public.atendhub_save_form_version(uuid,uuid,uuid,boolean,jsonb,jsonb,jsonb,boolean,timestamptz) to authenticated;
