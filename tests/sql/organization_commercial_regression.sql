-- Real permissions, MFA and tenant isolation. Every fixture is rolled back.
BEGIN;
INSERT INTO public.organizations(id,slug,name) VALUES
 ('11000000-0000-4000-8000-000000000001','commercial-profile-a','Issuer A'),
 ('11000000-0000-4000-8000-000000000002','commercial-profile-b','Issuer B');
INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('21000000-0000-4000-8000-000000000001','commercial-manager@example.test','{}'),
 ('21000000-0000-4000-8000-000000000002','commercial-employee@example.test','{}');
UPDATE public.profiles SET active=true,role='company_admin',organization_id='11000000-0000-4000-8000-000000000001'
 WHERE id='21000000-0000-4000-8000-000000000001';
UPDATE public.profiles SET active=true,role='collaborator',collaborator_type='internal',organization_id='11000000-0000-4000-8000-000000000001'
 WHERE id='21000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','21000000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"aal":"aal2","role":"authenticated"}',true);
UPDATE public.organizations SET commercial_document='{"issuer_name":"Verified Issuer A","issuer_tax_id":"PT500000001","payment_terms":"30 days"}'
 WHERE id='11000000-0000-4000-8000-000000000001';
DO $$ DECLARE affected int; BEGIN
 IF (SELECT commercial_document->>'issuer_tax_id' FROM public.organizations WHERE id='11000000-0000-4000-8000-000000000001')<>'PT500000001' THEN RAISE EXCEPTION 'Profile was not persisted';END IF;
 UPDATE public.organizations SET commercial_document='{"issuer_name":"Cross tenant"}' WHERE id='11000000-0000-4000-8000-000000000002';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'Cross-tenant update succeeded';END IF;
 BEGIN
  UPDATE public.organizations SET name='Changed identity' WHERE id='11000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'Manager edited ungranted column';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  UPDATE public.organizations SET commercial_document='{"unexpected":"value"}' WHERE id='11000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'Unknown profile fields accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  UPDATE public.organizations SET commercial_document='{"issuer_name":42}' WHERE id='11000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'Non-string profile field accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"aal":"aal1","role":"authenticated"}',true);
DO $$ DECLARE affected int; BEGIN
 UPDATE public.organizations SET commercial_document='{"issuer_name":"AAL1"}' WHERE id='11000000-0000-4000-8000-000000000001';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'AAL1 manager changed profile';END IF;
END $$;
SELECT set_config('request.jwt.claims','{"aal":"aal2","role":"authenticated"}',true);
SELECT set_config('request.jwt.claim.sub','21000000-0000-4000-8000-000000000002',true);
DO $$ DECLARE affected int; BEGIN
 IF (SELECT commercial_document->>'issuer_name' FROM public.organizations WHERE id='11000000-0000-4000-8000-000000000001')<>'Verified Issuer A' THEN RAISE EXCEPTION 'Employee cannot read own issuer profile';END IF;
 UPDATE public.organizations SET commercial_document='{"issuer_name":"Employee override"}' WHERE id='11000000-0000-4000-8000-000000000001';
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>0 THEN RAISE EXCEPTION 'Employee changed organization profile';END IF;
 IF EXISTS(SELECT 1 FROM public.organizations WHERE id='11000000-0000-4000-8000-000000000002') THEN RAISE EXCEPTION 'Foreign issuer profile leaked';END IF;
END $$;
ROLLBACK;
