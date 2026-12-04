begin;
alter table public.atendhub_meta_ad_insights add column video_half bigint, add column link_clicks bigint;
create or replace function public.atendhub_meta_import(p_org uuid,p_account text,p_from date,p_to date,p_started timestamptz,
  p_campaigns jsonb,p_ads jsonb,p_insights jsonb)
returns boolean language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('meta:'||p_org::text||':'||p_account,0));
  if not exists(select 1 from public.atendhub_meta_account_clients where organization_id=p_org and account_id=p_account) then raise exception 'ACCOUNT_NOT_LINKED'; end if;
  if p_to<p_from or p_to-p_from>=31 then raise exception 'INVALID_RANGE'; end if;
  if exists(select 1 from public.atendhub_meta_sync_days where organization_id=p_org and account_id=p_account and day between p_from and p_to and imported_at>p_started)
    then return false; end if;
  if exists(select 1 from jsonb_to_recordset(p_campaigns) p(campaign_id text)
      join public.atendhub_meta_campaigns c using(campaign_id)
      where c.organization_id=p_org and c.account_id<>p_account) then raise exception 'CAMPAIGN_ACCOUNT_CONFLICT'; end if;

  insert into public.atendhub_meta_campaigns(organization_id,account_id,campaign_id,name)
    select p_org,p_account,campaign_id,name from jsonb_to_recordset(p_campaigns) p(campaign_id text,name text)
    on conflict(organization_id,campaign_id) do update set name=excluded.name;
  perform public.atendhub_meta_classify(p_org,p_account);

  if exists(select 1 from jsonb_to_recordset(p_ads) p(ad_id text,campaign_id text)
      left join public.atendhub_meta_campaigns c on c.organization_id=p_org and c.campaign_id=p.campaign_id and c.account_id=p_account
      left join public.atendhub_meta_ads a on a.organization_id=p_org and a.ad_id=p.ad_id
      where c.campaign_id is null or (a.ad_id is not null and a.campaign_id<>p.campaign_id))
    then raise exception 'AD_CAMPAIGN_CONFLICT'; end if;
  insert into public.atendhub_meta_ads(organization_id,ad_id,campaign_id,name,creative_id,thumbnail,copy)
    select p_org,ad_id,campaign_id,name,creative_id,thumbnail,copy
    from jsonb_to_recordset(p_ads) p(ad_id text,campaign_id text,name text,creative_id text,thumbnail text,copy text)
    on conflict(organization_id,ad_id) do update set name=excluded.name,
      creative_id=coalesce(excluded.creative_id,atendhub_meta_ads.creative_id),
      thumbnail=coalesce(excluded.thumbnail,atendhub_meta_ads.thumbnail),copy=coalesce(excluded.copy,atendhub_meta_ads.copy);

  if exists(select 1 from jsonb_to_recordset(p_insights) p(ad_id text,day date)
      left join public.atendhub_meta_ads a on a.organization_id=p_org and a.ad_id=p.ad_id
      left join public.atendhub_meta_campaigns c on c.organization_id=p_org and c.campaign_id=a.campaign_id and c.account_id=p_account
      where c.campaign_id is null or p.day not between p_from and p_to)
    then raise exception 'INVALID_INSIGHT_SCOPE'; end if;
  delete from public.atendhub_meta_ad_insights i using public.atendhub_meta_ads ad, public.atendhub_meta_campaigns ca
    where i.organization_id=p_org and i.day between p_from and p_to
      and ad.organization_id=p_org and ad.ad_id=i.ad_id and ca.organization_id=p_org and ca.campaign_id=ad.campaign_id and ca.account_id=p_account;
  insert into public.atendhub_meta_ad_insights
    select p_org,ad_id,day,spend,impressions,form_leads,whatsapp_conversations,profile_visits,thruplays,video_half,link_clicks
    from jsonb_to_recordset(p_insights) p(ad_id text,day date,spend numeric,impressions bigint,
      form_leads bigint,whatsapp_conversations bigint,profile_visits bigint,thruplays bigint, video_half bigint, link_clicks bigint);
  insert into public.atendhub_meta_sync_days
    select p_org,p_account,p_from+n,p_started from generate_series(0,p_to-p_from) n
    on conflict(organization_id,account_id,day) do update set imported_at=excluded.imported_at;
  return true;
end $$;
revoke all on function public.atendhub_meta_import(uuid,text,date,date,timestamptz,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.atendhub_meta_import(uuid,text,date,date,timestamptz,jsonb,jsonb,jsonb) to service_role;
commit;
