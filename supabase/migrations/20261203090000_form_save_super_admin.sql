-- The ordinary writer is SECURITY INVOKER. Keep its RLS path for staff and
-- delegate the same atomic transaction for a verified organization superadmin.
create or replace function public.atendhub_admin_save_form_version(
  p_org uuid, p_client uuid, p_form uuid, p_create boolean, p_details jsonb,
  p_version jsonb, p_fields jsonb, p_publish boolean, p_expected_update timestamptz
) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.atendhub_team_members m
    where m.id = auth.uid() and m.organization_id = p_org
      and m.status = 'active' and m.role = 'super_admin')
    or not exists (select 1 from public.atendhub_clients c
      where c.id = p_client and c.organization_id = p_org)
    or (not p_create and not exists (select 1 from public.atendhub_forms f
      where f.id = p_form and f.client_id = p_client and f.organization_id = p_org))
    or (p_details->>'doctorId' is not null and not exists (
      select 1 from public.atendhub_professionals p where p.id = (p_details->>'doctorId')::uuid
      and p.organization_id = p_org and p.client_id = p_client))
  then raise insufficient_privilege; end if;
  return public.atendhub_save_form_version(p_org,p_client,p_form,p_create,p_details,
    p_version,p_fields,p_publish,p_expected_update);
end;
$$;
revoke all on function public.atendhub_admin_save_form_version(uuid,uuid,uuid,boolean,jsonb,jsonb,jsonb,boolean,timestamptz) from public, anon;
grant execute on function public.atendhub_admin_save_form_version(uuid,uuid,uuid,boolean,jsonb,jsonb,jsonb,boolean,timestamptz) to authenticated;
