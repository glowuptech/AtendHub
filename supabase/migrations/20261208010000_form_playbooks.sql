begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('form-materials', 'form-materials', false, 4194304, array['application/pdf'])
on conflict (id) do nothing;

alter table public.atendhub_leads
  add column form_purpose text check (form_purpose in ('registration', 'playbook')),
  add column form_campaign_id text;

update public.atendhub_leads set form_purpose='registration' where form_id is not null;

create function public.atendhub_stamp_form_purpose() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op = 'UPDATE' and old.form_id is not distinct from new.form_id
    and old.form_version_id is not distinct from new.form_version_id then
    return new;
  end if;
  if new.form_id is null then
    new.form_purpose := null;
  else
    select case when definition->'version'->>'purpose'='playbook' then 'playbook' else 'registration' end
      into new.form_purpose
    from public.atendhub_form_versions
    where id=new.form_version_id and form_id=new.form_id
      and organization_id=new.organization_id and client_id=new.client_id;
    new.form_purpose := coalesce(new.form_purpose, 'registration');
  end if;
  return new;
end;
$$;
create trigger atendhub_stamp_form_purpose before insert or update of form_id, form_version_id
on public.atendhub_leads for each row execute function public.atendhub_stamp_form_purpose();

update public.atendhub_leads as lead set form_campaign_id=attribution.campaign_id
from public.atendhub_paid_attributions as attribution
where attribution.channel='form' and attribution.lead_id=lead.id
  and attribution.organization_id=lead.organization_id and attribution.client_id=lead.client_id;

create function public.atendhub_stamp_form_campaign() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.channel='form' then
    update public.atendhub_leads set form_campaign_id=new.campaign_id
    where id=new.lead_id and organization_id=new.organization_id and client_id=new.client_id;
  end if;
  return new;
end;
$$;
create trigger atendhub_stamp_form_campaign after insert or update of campaign_id
on public.atendhub_paid_attributions for each row execute function public.atendhub_stamp_form_campaign();

create index atendhub_leads_form_purpose on public.atendhub_leads(organization_id,client_id,form_purpose);
create index atendhub_leads_form_campaign on public.atendhub_leads(organization_id,client_id,form_campaign_id)
where form_campaign_id is not null;

commit;
