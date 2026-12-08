-- Synthetic, disposable SQL load. No production identities or remote writes.
BEGIN;
INSERT INTO auth.users(id,email,raw_user_meta_data)
 SELECT md5('tercis-perf-peer-'||n)::uuid,'perf-peer-'||n||'@example.test','{}'::jsonb
 FROM generate_series(1,200) n;
UPDATE public.profiles SET role='collaborator',active=true,
 organization_id='00000000-0000-4000-8000-000000000900'
 WHERE id IN (SELECT md5('tercis-perf-peer-'||n)::uuid FROM generate_series(1,200) n);
INSERT INTO public.tercis_direct_messages(sender_id,recipient_id,body,created_at)
 SELECT CASE WHEN n%2=0 THEN '00000000-0000-4000-8000-000000000001'::uuid ELSE md5('tercis-perf-peer-'||peer)::uuid END,
 CASE WHEN n%2=0 THEN md5('tercis-perf-peer-'||peer)::uuid ELSE '00000000-0000-4000-8000-000000000001'::uuid END,
 'Synthetic performance message '||n,now()-n*interval '1 minute'
 FROM generate_series(1,200) peer CROSS JOIN generate_series(1,50) n;
ANALYZE public.tercis_direct_messages;
ANALYZE public.profiles;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$ DECLARE previews jsonb; BEGIN
 previews=public.tercis_conversation_previews(ARRAY(SELECT md5('tercis-perf-peer-'||n)::uuid FROM generate_series(1,200) n));
 IF jsonb_array_length(previews)<>200 OR (SELECT count(*) FROM jsonb_array_elements(previews) r WHERE r->'message'<>'null'::jsonb)<>200 THEN
  RAISE EXCEPTION 'Performance fixture lost conversations';
 END IF;
END $$;
EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON)
 SELECT public.tercis_conversation_previews(ARRAY(SELECT md5('tercis-perf-peer-'||n)::uuid FROM generate_series(1,200) n));
ROLLBACK;
