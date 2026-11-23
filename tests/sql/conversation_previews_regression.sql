BEGIN;
-- Existing CI fixtures provide active A administrators/collaborators.
INSERT INTO public.tercis_direct_messages(id,sender_id,recipient_id,body,created_at) VALUES
 ('00000000-0000-4000-8000-000000009901','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','Quiet conversation','2020-01-01'),
 ('00000000-0000-4000-8000-000000009902','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','Latest incoming','2090-01-01'),
 ('00000000-0000-4000-8000-000000009903','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','Latest tie','2090-01-01');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claims='{"aal":"aal2"}';
DO $$ DECLARE result jsonb; BEGIN
 result=public.tercis_conversation_previews(ARRAY[
  '00000000-0000-4000-8000-000000000003'::uuid,
  '00000000-0000-4000-8000-000000000003'::uuid,
  '00000000-0000-4000-8000-000000000008'::uuid]);
 IF jsonb_array_length(result)<>2 THEN RAISE EXCEPTION 'Missing or duplicate peers'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result) r WHERE r->>'peer_id'='00000000-0000-4000-8000-000000000003' AND r->'message'->>'id'='00000000-0000-4000-8000-000000009903') THEN RAISE EXCEPTION 'Wrong latest conversation message'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(result) r WHERE r->>'peer_id'='00000000-0000-4000-8000-000000000008' AND r->'message'<>'null'::jsonb) THEN RAISE EXCEPTION 'Unauthorized peer exposed'; END IF;
 IF public.tercis_conversation_previews('{}'::uuid[])<>'[]'::jsonb THEN RAISE EXCEPTION 'Empty batch incorrect'; END IF;
 BEGIN
  PERFORM public.tercis_conversation_previews(array_fill('00000000-0000-4000-8000-000000000003'::uuid,ARRAY[201]));
  RAISE EXCEPTION 'Oversized batch accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.tercis_conversation_previews(ARRAY[NULL]::uuid[]);
  RAISE EXCEPTION 'Null peer accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN
  PERFORM public.tercis_conversation_previews('{}'::uuid[]);
  RAISE EXCEPTION 'Anonymous RPC allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
