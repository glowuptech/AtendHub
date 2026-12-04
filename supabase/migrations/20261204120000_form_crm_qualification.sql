begin;
alter table public.atendhub_form_capi
  add column crm_qualification_enabled boolean not null default false;

create table public.atendhub_form_crm_qualification (
  lead_id uuid primary key references public.atendhub_leads(id) on delete cascade,
  form_id uuid not null references public.atendhub_forms(id) on delete cascade,
  pixel_id text not null,
  occurred_at timestamptz not null,
  test_code text,
  queued_at timestamptz
);
alter table public.atendhub_form_crm_qualification enable row level security;
revoke all on public.atendhub_form_crm_qualification from public, anon, authenticated;
grant select, update, delete on public.atendhub_form_crm_qualification to service_role;
create index form_crm_qualification_pending on public.atendhub_form_crm_qualification(occurred_at) where queued_at is null;

create function public.atendhub_queue_form_crm_qualification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.qualified_at is not null or new.qualified_at is null
    or new.form_id is null or new.meta_tracking_declined then return new; end if;

  insert into public.atendhub_form_crm_qualification(lead_id, form_id, pixel_id, occurred_at, test_code)
  select new.id, f.id, c.pixel_id, new.qualified_at, c.test_code
  from public.atendhub_forms f
  join public.atendhub_form_capi c on c.form_id=f.id
  join public.atendhub_form_match_origin m on m.lead_id=new.id and m.form_id=f.id and m.pixel_id=c.pixel_id
  where f.id=new.form_id and f.organization_id=new.organization_id and f.client_id=new.client_id
    and new.capture_status='completed' and c.crm_qualification_enabled
  on conflict (lead_id) do nothing;
  return new;
end;
$$;
revoke all on function public.atendhub_queue_form_crm_qualification() from public, anon, authenticated;
create trigger atendhub_queue_form_crm_qualification
after update of qualified_at on public.atendhub_leads for each row
execute function public.atendhub_queue_form_crm_qualification();
commit;
