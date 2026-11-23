-- Cache statement-constant JWT identity in initplans, preserving every policy, role,
-- command, permissive/restrictive mode and business predicate. No grants are widened.
-- Local migration only; review and authorize before applying to a hosted project.

-- Cover actual quote detail and note-history parent lookups.
CREATE INDEX IF NOT EXISTS tercis_budget_items_parent_sort ON public.budget_items(budget_id,sort_order,id);
CREATE INDEX IF NOT EXISTS tercis_budget_messages_parent_id ON public.budget_messages(budget_id,id);

ALTER POLICY "Audit readable by admins" ON "public"."audit_logs"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['app_admin'::text, 'company_admin'::text, 'admin'::text])));

ALTER POLICY "Budget items delete mirrors budget" ON "public"."budget_items"
 USING ((budget_id IN ( SELECT budgets.id
   FROM budgets
  WHERE ((( SELECT profiles.role
           FROM profiles
          WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text) OR (budgets.created_by = (SELECT auth.uid())) OR (budgets.assigned_to = (SELECT auth.uid()))))));

ALTER POLICY "Budget items insert mirrors budget" ON "public"."budget_items"
 WITH CHECK ((budget_id IN ( SELECT budgets.id
   FROM budgets
  WHERE ((( SELECT profiles.role
           FROM profiles
          WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text) OR (budgets.created_by = (SELECT auth.uid())) OR (budgets.assigned_to = (SELECT auth.uid()))))));

ALTER POLICY "Budget items update mirrors budget" ON "public"."budget_items"
 USING ((budget_id IN ( SELECT budgets.id
   FROM budgets
  WHERE ((( SELECT profiles.role
           FROM profiles
          WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text) OR (budgets.created_by = (SELECT auth.uid())) OR (budgets.assigned_to = (SELECT auth.uid()))))))
 WITH CHECK ((budget_id IN ( SELECT budgets.id
   FROM budgets
  WHERE ((( SELECT profiles.role
           FROM profiles
          WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text) OR (budgets.created_by = (SELECT auth.uid())) OR (budgets.assigned_to = (SELECT auth.uid()))))));

ALTER POLICY "Admin and collaborators can insert budgets" ON "public"."budgets"
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['admin'::text, 'collaborator'::text])));

ALTER POLICY "Admin can delete budgets" ON "public"."budgets"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text));

ALTER POLICY "Admin can update all budgets" ON "public"."budgets"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text))
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text));

ALTER POLICY "Admin sees all budgets" ON "public"."budgets"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text));

ALTER POLICY "Clients see their company budgets" ON "public"."budgets"
 USING (((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'client'::text) AND (company_id = ( SELECT profiles.company_id
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))))));

ALTER POLICY "Collaborators can delete own budgets" ON "public"."budgets"
 USING (((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'collaborator'::text) AND (created_by = (SELECT auth.uid()))));

ALTER POLICY "Collaborators can update own budgets" ON "public"."budgets"
 USING (((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'collaborator'::text) AND ((created_by = (SELECT auth.uid())) OR (assigned_to = (SELECT auth.uid())))))
 WITH CHECK (((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'collaborator'::text) AND ((created_by = (SELECT auth.uid())) OR (assigned_to = (SELECT auth.uid())))));

ALTER POLICY "Collaborators see own budgets" ON "public"."budgets"
 USING (((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'collaborator'::text) AND ((created_by = (SELECT auth.uid())) OR (assigned_to = (SELECT auth.uid())))));

ALTER POLICY "Admin and collaborators can insert companies" ON "public"."companies"
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['admin'::text, 'collaborator'::text])));

ALTER POLICY "Admin and collaborators can read companies" ON "public"."companies"
 USING (((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['admin'::text, 'collaborator'::text])) OR (id = ( SELECT profiles.company_id
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))))));

ALTER POLICY "Admin and collaborators can update companies" ON "public"."companies"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['admin'::text, 'collaborator'::text])))
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['admin'::text, 'collaborator'::text])));

ALTER POLICY "Admin can delete companies" ON "public"."companies"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text));

ALTER POLICY "Company admins manage company settings" ON "public"."company_settings"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['company_admin'::text, 'admin'::text, 'app_admin'::text])))
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['company_admin'::text, 'admin'::text, 'app_admin'::text])));

ALTER POLICY "Company members read company settings" ON "public"."company_settings"
 USING (((company_id = ( SELECT profiles.company_id
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid())))) OR (( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['app_admin'::text, 'admin'::text]))));

ALTER POLICY "Admin can delete custom items" ON "public"."custom_catalog_items"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text));

ALTER POLICY "Admin can insert custom items" ON "public"."custom_catalog_items"
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text));

ALTER POLICY "Admin can update custom items" ON "public"."custom_catalog_items"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text))
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = 'admin'::text));

ALTER POLICY "Company admins manage customer types" ON "public"."customer_types"
 USING ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['company_admin'::text, 'admin'::text, 'app_admin'::text])))
 WITH CHECK ((( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['company_admin'::text, 'admin'::text, 'app_admin'::text])));

ALTER POLICY "Company members read customer types" ON "public"."customer_types"
 USING (((company_id = ( SELECT profiles.company_id
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid())))) OR (( SELECT profiles.role
   FROM profiles
  WHERE (profiles.id = (SELECT auth.uid()))) = ANY (ARRAY['app_admin'::text, 'admin'::text]))));

ALTER POLICY "Tercis read own organization" ON "public"."organizations"
 USING (((id = tercis_current_organization_id()) OR (EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = (SELECT auth.uid())) AND (p.role = 'app_admin'::text) AND (p.active IS TRUE))))));

ALTER POLICY "Users can update own profile" ON "public"."profiles"
 USING (((SELECT auth.uid()) = id))
 WITH CHECK (((SELECT auth.uid()) = id));

ALTER POLICY "Participants read authorized calls" ON "public"."tercis_calls"
 USING ((((caller_id = (SELECT auth.uid())) AND tercis_messaging.can_contact(callee_id)) OR ((callee_id = (SELECT auth.uid())) AND tercis_messaging.can_contact(caller_id))));

ALTER POLICY "Participants see contact requests" ON "public"."tercis_contact_links"
 USING (((((SELECT auth.uid()) = requester_id) OR ((SELECT auth.uid()) = recipient_id)) AND tercis_messaging.can_use_chat()));

ALTER POLICY "Participants read authorized direct messages" ON "public"."tercis_direct_messages"
 USING ((((sender_id = (SELECT auth.uid())) AND tercis_messaging.can_contact(recipient_id)) OR ((recipient_id = (SELECT auth.uid())) AND tercis_messaging.can_contact(sender_id))));
