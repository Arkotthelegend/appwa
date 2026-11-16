-- Run on the Supabase project that stores evidence. Local PostgreSQL does not need this file.
-- Runtime access is mediated by NestJS using the project's backend-only Storage key.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-evidence', 'payment-evidence', false, 5242880, array['image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists payment_evidence_server_only on storage.objects;
create policy payment_evidence_server_only on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'payment-evidence')
  with check (bucket_id <> 'payment-evidence');
commit;
