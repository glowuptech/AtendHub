insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('client-brand-references', 'client-brand-references', false, 4194304,
  array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
