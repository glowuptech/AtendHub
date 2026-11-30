begin;
alter table public.atendhub_leads add column meta_tracking_declined boolean not null default false;
create table public.atendhub_form_conversion_delivery (
 id uuid primary key default gen_random_uuid(), form_id uuid not null references public.atendhub_forms(id) on delete cascade,
 pixel_id text not null,event_name text not null,event_id uuid not null,occurred_at timestamptz not null default now(),
 payload jsonb, test_code text, attempts integer not null default 0,next_attempt timestamptz not null default now(),
 accepted_at timestamptz, unique(form_id,pixel_id,event_name,event_id)
);
create index form_conversion_due on public.atendhub_form_conversion_delivery(next_attempt) where payload is not null;
create table public.atendhub_form_match_origin (
 lead_id uuid primary key references public.atendhub_leads(id) on delete cascade,form_id uuid not null references public.atendhub_forms(id) on delete cascade,
 pixel_id text not null,fbp text,fbc text,created_at timestamptz not null default now()
);
alter table public.atendhub_form_match_origin enable row level security;
alter table public.atendhub_form_conversion_delivery enable row level security;
revoke all on public.atendhub_form_match_origin,public.atendhub_form_conversion_delivery from public, anon,authenticated;
grant select,insert,update,delete on public.atendhub_form_match_origin,public.atendhub_form_conversion_delivery to service_role;
create function public.atendhub_conversion_totals(p_org uuid,p_client uuid,p_pixel text,p_start timestamptz,p_end timestamptz)
returns table(event text, registered bigint,accepted bigint,pending bigint,expired bigint) language sql stable set search_path=public,pg_temp as $$
 select d.event_name,count(*),count(d.accepted_at),
 count(*) filter(where d.accepted_at is null and d.occurred_at>now()-interval '7 days'),
 count(*) filter(where d.accepted_at is null and d.occurred_at<=now()-interval '7 days')
 from atendhub_form_conversion_delivery d join atendhub_forms f on f.id=d.form_id
 where f.organization_id=p_org and (p_client is null or p_client=f.client_id) and d.pixel_id=p_pixel
 and d.test_code is null and d.occurred_at>=p_start and d.occurred_at<p_end group by 1;
$$;
revoke all on function public.atendhub_conversion_totals(uuid,uuid,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.atendhub_conversion_totals(uuid,uuid,text,timestamptz,timestamptz) to service_role;
commit;
