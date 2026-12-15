DO $test$
DECLARE
  original_role text := current_user;
  original_sub text := current_setting('request.jwt.claim.sub', true);
  actor record;
  outsider uuid := '00000000-0000-0000-0000-000000000000';
  table_name text;
  expected bigint;
  actual bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = outsider)
    OR EXISTS (SELECT 1 FROM public.workshop_assignments WHERE user_id = outsider) THEN
    RAISE EXCEPTION 'Test identity is not unassigned';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', outsider::text, true);
  PERFORM set_config('role', 'authenticated', true);
  FOREACH table_name IN ARRAY ARRAY['attendance','workers','archive_batches','workshop_archive_summaries','worker_archive_summaries','contractor_archive_summaries'] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', table_name) INTO actual;
    IF actual <> 0 THEN RAISE EXCEPTION 'Unassigned account can read % rows in %', actual, table_name; END IF;
  END LOOP;
  SELECT count(*) INTO actual FROM storage.objects WHERE bucket_id = 'workshop-files';
  IF actual <> 0 THEN RAISE EXCEPTION 'Unassigned account can read existing workshop files'; END IF;
  PERFORM set_config('role', original_role, true);
  FOR actor IN SELECT DISTINCT user_id FROM public.user_roles LOOP
    FOREACH table_name IN ARRAY ARRAY['attendance','workers','archive_batches','worker_archive_summaries'] LOOP
      EXECUTE format('SELECT count(*) FROM public.%I', table_name) INTO expected;
      PERFORM set_config('request.jwt.claim.sub', actor.user_id::text, true);
      PERFORM set_config('role', 'authenticated', true);
      EXECUTE format('SELECT count(*) FROM public.%I', table_name) INTO actual;
      PERFORM set_config('role', original_role, true);
      IF actual <> expected THEN RAISE EXCEPTION 'Managed team history or archive totals lost in %', table_name; END IF;
    END LOOP;
    SELECT count(*) INTO expected FROM public.workshop_archive_summaries s
      WHERE public.has_role(actor.user_id, 'admin')
        OR EXISTS (SELECT 1 FROM public.workshop_assignments wa WHERE wa.user_id = actor.user_id AND wa.workshop_id = s.workshop_id);
    PERFORM set_config('role', 'authenticated', true);
    SELECT count(*) INTO actual FROM public.workshop_archive_summaries;
    PERFORM set_config('role', original_role, true);
    IF actual <> expected THEN RAISE EXCEPTION 'Workshop summary assignment check failed'; END IF;
    SELECT count(*) INTO expected FROM public.contractor_archive_summaries WHERE public.has_role(actor.user_id, 'admin');
    PERFORM set_config('role', 'authenticated', true);
    SELECT count(*) INTO actual FROM public.contractor_archive_summaries;
    PERFORM set_config('role', original_role, true);
    IF actual <> expected THEN RAISE EXCEPTION 'Contractor summary administrator check failed'; END IF;
    SELECT count(*) INTO expected FROM storage.objects o
      WHERE o.bucket_id = 'workshop-files' AND (
        o.owner_id = actor.user_id::text OR public.has_role(actor.user_id, 'admin')
        OR EXISTS (SELECT 1 FROM public.workshop_files wf WHERE wf.file_path = o.name AND (
          wf.uploaded_by = actor.user_id
          OR EXISTS (SELECT 1 FROM public.workshop_assignments wa WHERE wa.user_id = actor.user_id AND wa.workshop_id = wf.workshop_id)
        ))
      );
    PERFORM set_config('role', 'authenticated', true);
    SELECT count(*) INTO actual FROM storage.objects WHERE bucket_id = 'workshop-files';
    PERFORM set_config('role', original_role, true);
    IF actual <> expected THEN RAISE EXCEPTION 'File ownership, uploader, or workshop access check failed'; END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub', coalesce(original_sub, ''), true);
END;
$test$;