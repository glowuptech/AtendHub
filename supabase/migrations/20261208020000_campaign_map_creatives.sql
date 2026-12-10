insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-map-creatives', 'campaign-map-creatives', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'])
on conflict (id) do nothing;
