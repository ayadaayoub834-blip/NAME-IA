CREATE TABLE public.dubbing_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, source_path text NOT NULL, source_language text NOT NULL, target_language text NOT NULL, file_name text NOT NULL, clone_voice boolean NOT NULL DEFAULT true, status text NOT NULL DEFAULT 'uploading' CHECK(status IN ('uploading','queued','preparing','processing','completed','failed','credit_required')), project_id text, language_id text, duration_seconds integer CHECK(duration_seconds > 0), srt text, charged_at timestamptz, error_message text, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX dubbing_jobs_owner_idx ON public.dubbing_jobs(user_id, created_at DESC);
CREATE UNIQUE INDEX dubbing_jobs_one_active ON public.dubbing_jobs(user_id) WHERE status IN ('uploading','queued','preparing','processing','credit_required');
GRANT SELECT ON public.dubbing_jobs TO authenticated;
GRANT ALL ON public.dubbing_jobs TO service_role;
ALTER TABLE public.dubbing_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own dubbing jobs" ON public.dubbing_jobs FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE OR REPLACE FUNCTION public.finish_dubbing_job(_job_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j public.dubbing_jobs%ROWTYPE; b integer;
BEGIN
 SELECT * INTO j FROM public.dubbing_jobs WHERE id = _job_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Job not found'; END IF;
 IF j.charged_at IS NOT NULL THEN RETURN true; END IF;
 IF j.status NOT IN ('processing','credit_required') OR j.duration_seconds IS NULL OR j.srt IS NULL OR length(j.srt)=0 THEN RAISE EXCEPTION 'Output not verified'; END IF;
 SELECT balance_seconds INTO b FROM public.user_credits WHERE user_id=j.user_id FOR UPDATE;
 IF NOT public.has_role(j.user_id,'admin') THEN
  IF b IS NULL OR b < j.duration_seconds THEN UPDATE public.dubbing_jobs SET status='credit_required' WHERE id=j.id; RETURN false; END IF;
  UPDATE public.user_credits SET balance_seconds=balance_seconds-j.duration_seconds,updated_at=now() WHERE user_id=j.user_id;
 END IF;
 UPDATE public.dubbing_jobs SET status='completed',charged_at=now(),error_message=NULL WHERE id=j.id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.finish_dubbing_job(uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_dubbing_job(uuid) TO service_role;
REVOKE EXECUTE ON FUNCTION public.consume_credits(integer) FROM authenticated;
COMMENT ON FUNCTION public.consume_credits(integer) IS 'DEPRECATED: use server-verified finish_dubbing_job after real output completion';
CREATE POLICY "Upload own dubbing source" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='dubbing-sources' AND (storage.foldername(name))[1]=(select auth.uid())::text);
CREATE POLICY "Read own dubbing source" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='dubbing-sources' AND (storage.foldername(name))[1]=(select auth.uid())::text);
