begin;
create function public.atendhub_form_pixel_catalog(p_org uuid,p_client uuid)
returns table(pixel text,form_id uuid,name text) language sql stable set search_path=public,pg_temp as $$
  select distinct v.definition #>> '{version,settings,tracking,pixelId}', f.id,f.name
  from atendhub_form_versions v join atendhub_forms f on f.id=v.form_id
  where f.organization_id=p_org and (p_client is null or f.client_id=p_client) and v.state='snapshot'
    and v.definition #>> '{version,settings,tracking,pixelId}' ~ '^[0-9]{5,30}$'
$$;

-- Preserve completion time independently of subsequent CRM edits.
alter table public.atendhub_leads add column form_completed_at timestamptz;
create function public.atendhub_stamp_form_completion() returns trigger language plpgsql as $$
begin
  if new.capture_status='completed' and new.form_id is not null and new.idempotency_key is not null
    and (tg_op='INSERT' or old.capture_status is distinct from new.capture_status) then new.form_completed_at:=now(); end if;
  return new;
end $$;
create trigger stamp_form_completion before insert or update of capture_status on public.atendhub_leads
for each row execute function public.atendhub_stamp_form_completion();

create function public.atendhub_pixel_daily(p_org uuid,p_client uuid,p_pixel text,p_start timestamptz,p_end timestamptz)
returns table(day text,event text,count bigint) language sql stable set search_path=public,pg_temp as $$
  with versions as (
    select v.id,v.definition #> '{version,settings,tracking}' tracking
    from atendhub_form_versions v where v.organization_id=p_org and (p_client is null or v.client_id=p_client)
      and v.state='snapshot' and v.definition #>> '{version,settings,tracking,pixelId}'=p_pixel
  ), events as (
    select e.occurred_at ts,case when e.event_type='view' then 'PageView' else substring(e.action_id from 7) end label
    from atendhub_public_form_events e join versions v on v.id=e.form_version_id
    where e.occurred_at>=p_start and e.occurred_at<p_end and
      ((e.event_type='view' and coalesce(v.tracking->>'pageView','true')='true') or
       (e.event_type='action' and e.action_id like 'pixel:%'))
    union all
    select l.form_completed_at,'Lead' from atendhub_leads l join versions v on v.id=l.form_version_id
    where coalesce(v.tracking->>'lead','true')='true' and l.form_completed_at>=p_start and l.form_completed_at<p_end
    union all
    select p.occurred_at,'Purchase' from atendhub_confirmed_purchases p join atendhub_forms f on f.id=p.form_id
    where f.organization_id=p_org and (p_client is null or f.client_id=p_client) and p.pixel_id=p_pixel
      and p.occurred_at>=p_start and p.occurred_at<p_end
  ) select to_char(ts at time zone 'America/Sao_Paulo','YYYY-MM-DD'),label,count(*) from events group by 1,2 order by 1,2;
$$;
revoke all on function public.atendhub_pixel_daily(uuid,uuid,text,timestamptz,timestamptz), public.atendhub_form_pixel_catalog(uuid,uuid) from public,anon,authenticated;
grant execute on function public.atendhub_pixel_daily(uuid,uuid,text,timestamptz,timestamptz), public.atendhub_form_pixel_catalog(uuid,uuid) to service_role;
commit;
