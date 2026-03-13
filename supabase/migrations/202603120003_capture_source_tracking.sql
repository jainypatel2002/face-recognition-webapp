alter table public.scan_logs
  add column if not exists capture_mode text not null default 'live_camera'
  check (capture_mode in ('live_camera', 'file_upload'));

alter table public.person_images
  add column if not exists source_type text not null default 'upload'
  check (source_type in ('capture', 'upload'));

create index if not exists scan_logs_capture_mode_idx
  on public.scan_logs(capture_mode);

create index if not exists person_images_source_type_idx
  on public.person_images(source_type);
