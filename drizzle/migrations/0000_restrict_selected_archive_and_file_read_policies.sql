ALTER POLICY "All authenticated can view attendance" ON public.attendance TO authenticated USING (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'co_admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'user'::public.app_role))
);
ALTER POLICY "All users can view workers" ON public.workers TO authenticated USING (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'co_admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'user'::public.app_role))
);
ALTER POLICY "Authenticated read archive batches" ON public.archive_batches TO authenticated USING (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'co_admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'user'::public.app_role))
);
ALTER POLICY "Authenticated read worker summaries" ON public.worker_archive_summaries TO authenticated USING (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'co_admin'::public.app_role))
  OR (select public.has_role((select auth.uid()), 'user'::public.app_role))
);
ALTER POLICY "Authenticated read workshop summaries" ON public.workshop_archive_summaries TO authenticated USING (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  OR public.user_has_workshop_access((select auth.uid()), workshop_id)
);
ALTER POLICY "Authenticated read contractor summaries" ON public.contractor_archive_summaries TO authenticated USING (
  (select public.has_role((select auth.uid()), 'admin'::public.app_role))
);
ALTER POLICY "Authenticated users can view workshop files" ON storage.objects TO authenticated USING (
  bucket_id = 'workshop-files'
  AND (
    owner_id = (select auth.uid()::text)
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR EXISTS (
      SELECT 1 FROM public.workshop_files wf
      WHERE wf.file_path = objects.name
        AND (wf.uploaded_by = (select auth.uid())
          OR public.user_has_workshop_access((select auth.uid()), wf.workshop_id))
    )
  )
);