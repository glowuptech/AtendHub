insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('landing-fonts','landing-fonts',true,4194304,array['font/woff2','font/woff','font/ttf','font/otf'])
on conflict (id) do nothing;
