BEGIN;
INSERT INTO public.organizations(id,slug,name) VALUES
 ('10000000-0000-4000-8000-000000000001','approval-a','Approval A'),
 ('10000000-0000-4000-8000-000000000002','approval-b','Approval B');
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('20000000-0000-4000-8000-000000000001','approval-admin@example.test','{}'),
 ('20000000-0000-4000-8000-000000000002','approval-invitee@example.test','{}'),
 ('20000000-0000-4000-8000-000000000003','approval-foreign@example.test','{}');
UPDATE public.profiles SET active=true,role='company_admin',organization_id='10000000-0000-4000-8000-000000000001' WHERE id='20000000-0000-4000-8000-000000000001';
UPDATE public.profiles SET organization_id='10000000-0000-4000-8000-000000000002' WHERE id='20000000-0000-4000-8000-000000000003';
INSERT INTO public.organization_invites(id,organization_id,email,invited_by) VALUES
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','approval-invitee@example.test','20000000-0000-4000-8000-000000000001');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claims','{"aal":"aal1","role":"authenticated"}',true);
SELECT public.tercis_accept_organization_invite('30000000-0000-4000-8000-000000000001');
DO $$ BEGIN
 BEGIN PERFORM public.tercis_account_directory();RAISE EXCEPTION 'Inactive account read directory';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 BEGIN PERFORM public.tercis_account_directory();RAISE EXCEPTION 'AAL1 admin read directory';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
SELECT set_config('request.jwt.claims','{"aal":"aal2","role":"authenticated"}',true);
DO $$ DECLARE page jsonb; BEGIN
 page:=public.tercis_account_directory('approval-invitee','inactive');
 IF (page->>'total')::int<>1 OR page->'items'->0->>'role'<>'client' THEN RAISE EXCEPTION 'Invitee unavailable for approval';END IF;
 IF public.tercis_account_directory()::text LIKE '%approval-foreign%' THEN RAISE EXCEPTION 'Foreign tenant leaked';END IF;
 PERFORM public.tercis_admin_update_user('20000000-0000-4000-8000-000000000002','collaborator',true,NULL);
 IF (public.tercis_account_directory('approval-invitee','active')->>'total')::int<>1 THEN RAISE EXCEPTION 'Approval not persisted';END IF;
 PERFORM public.tercis_admin_update_user('20000000-0000-4000-8000-000000000002','client',false,NULL);
 IF public.tercis_company_team()::text LIKE '%approval-invitee%' THEN RAISE EXCEPTION 'Client leaked to peers';END IF;
 IF (public.tercis_account_directory('approval-invitee','inactive')->>'total')::int<>1 THEN RAISE EXCEPTION 'Suspended client disappeared';END IF;
 IF (public.tercis_account_directory('', 'all',25)->>'items')<>'[]' THEN RAISE EXCEPTION 'Pagination ignored';END IF;
 BEGIN PERFORM public.tercis_admin_update_user('20000000-0000-4000-8000-000000000003','collaborator',true,NULL);RAISE EXCEPTION 'Cross-tenant approval allowed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
RESET ROLE;
UPDATE public.profiles SET active=true,role='collaborator' WHERE id='20000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 BEGIN PERFORM public.tercis_account_directory();RAISE EXCEPTION 'Collaborator read management';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $$;
ROLLBACK;
