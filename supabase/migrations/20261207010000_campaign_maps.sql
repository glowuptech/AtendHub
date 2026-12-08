alter table public.atendhub_campaign_plans
  add constraint atendhub_campaign_plans_scope_key unique (id, client_id, organization_id);

create table public.atendhub_campaign_maps (
  plan_id uuid primary key,
  organization_id uuid not null,
  client_id uuid not null,
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  published_document jsonb,
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  foreign key (plan_id, client_id, organization_id)
    references public.atendhub_campaign_plans(id, client_id, organization_id) on delete cascade
);
alter table public.atendhub_campaign_maps enable row level security;
revoke all on public.atendhub_campaign_maps from public, anon, authenticated;
grant select, insert, update on public.atendhub_campaign_maps to service_role;

alter table public.atendhub_campaign_maps
  add column published_by uuid references public.atendhub_team_members(id);

alter table public.atendhub_production_tasks add column campaign_map_node_id uuid;
create unique index atendhub_production_campaign_map_node
  on public.atendhub_production_tasks (organization_id, client_id, campaign_map_node_id);

create function public.atendhub_publish_campaign_map_tasks()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.published_document is null or new.published_by is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.published_document is not distinct from new.published_document then
    return new;
  end if;

  insert into public.atendhub_production_tasks (
    id, organization_id, client_id, plan_id, campaign_map_node_id, vida,
    title, brief, kind, stage, priority, created_by
  )
  select gen_random_uuid(), new.organization_id, new.client_id, new.plan_id, (ad->>'id')::uuid,
    (array['ATR','INT','DES','ACA'])[(ad->>'lane')::integer + 1],
    left(coalesce(nullif(trim(ad->'values'->>'Nome do criativo'), ''), 'Vídeo do anúncio'), 180),
    left(concat_ws(E'\n\n',
      nullif(ad->'values'->>'Roteiro', ''),
      nullif(ad->'values'->>'Orientações para o vídeo', '')
    ), 16000),
    'video', 'script', 'normal', new.published_by
  from jsonb_array_elements(new.published_document->'nodes') as ad
  where ad->>'type' = 'ad'
    and ad->'values'->>'Formato' = 'Vídeo'
    and ad->'values'->'Criar vídeo' = 'true'::jsonb
  on conflict (organization_id, client_id, campaign_map_node_id) do nothing;

  return new;
end;
$$;

create trigger atendhub_campaign_map_publish_tasks
after insert or update of published_document on public.atendhub_campaign_maps
for each row execute function public.atendhub_publish_campaign_map_tasks();
