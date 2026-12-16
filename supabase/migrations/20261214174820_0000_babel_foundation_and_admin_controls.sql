/*
# Create the BABEL dubbing foundation and admin controls

1. New Tables
- `user_credits`: one row per account containing remaining credit seconds.
- `user_roles`: account roles used for admin authorization.
- `dubbing_jobs`: uploads, provider state, translated SRT, selected mode, and verified credit cost.
- `app_settings`: protected settings for trial seconds, credit rates, and plan limits/prices.

2. New Columns
- `dubbing_jobs.mode`: `dubbing` or `subtitles`.
- `dubbing_jobs.burn_subtitles`: whether the client renders subtitles into downloaded video.
- `dubbing_jobs.credit_rate`: rate captured when a job starts.
- `dubbing_jobs.credit_cost_seconds`: verified amount charged when a job completes.

3. Security
- RLS is enabled on every application table.
- Authenticated users read only their own account data and jobs.
- Admin settings and account changes are server-mediated and restricted to the designated administrator or an existing admin.
- Credit balances and roles are never browser-writable.
- Source storage is private and scoped to each authenticated user's folder.

4. Important Notes
- New accounts receive the current `trial_seconds` setting.
- `ayadaayoub834@gmail.com` is designated as the BABEL administrator.
- The migration is idempotent and safe to replay.
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role' AND typnamespace = 'public'::regnamespace) THEN
    CREATE TYPE public.app_role AS ENUM ('admin', 'user');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  trial_seconds integer NOT NULL DEFAULT 60 CHECK (trial_seconds BETWEEN 0 AND 86400),
  dubbing_rate numeric(8, 4) NOT NULL DEFAULT 1 CHECK (dubbing_rate >= 0 AND dubbing_rate <= 100),
  subtitles_rate numeric(8, 4) NOT NULL DEFAULT 0.5 CHECK (subtitles_rate >= 0 AND subtitles_rate <= 100),
  pro_price numeric(10, 2) NOT NULL DEFAULT 19 CHECK (pro_price >= 0),
  pro_monthly_credits integer NOT NULL DEFAULT 1800 CHECK (pro_monthly_credits >= 0),
  business_price numeric(10, 2) NOT NULL DEFAULT 49 CHECK (business_price >= 0),
  business_monthly_credits integer NOT NULL DEFAULT 12000 CHECK (business_monthly_credits >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_credits (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance_seconds integer NOT NULL DEFAULT 60 CHECK (balance_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
CREATE TABLE IF NOT EXISTS public.dubbing_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_path text NOT NULL,
  source_language text NOT NULL,
  target_language text NOT NULL,
  file_name text NOT NULL,
  clone_voice boolean NOT NULL DEFAULT true,
  mode text NOT NULL DEFAULT 'dubbing' CHECK (mode IN ('dubbing', 'subtitles')),
  burn_subtitles boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading','queued','preparing','processing','completed','failed','credit_required')),
  project_id text,
  language_id text,
  duration_seconds integer CHECK(duration_seconds > 0),
  credit_rate numeric(8, 4) NOT NULL DEFAULT 1 CHECK (credit_rate >= 0 AND credit_rate <= 100),
  credit_cost_seconds integer CHECK(credit_cost_seconds >= 0),
  srt text,
  charged_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.dubbing_jobs ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'dubbing';
ALTER TABLE public.dubbing_jobs ADD COLUMN IF NOT EXISTS burn_subtitles boolean NOT NULL DEFAULT false;
ALTER TABLE public.dubbing_jobs ADD COLUMN IF NOT EXISTS credit_rate numeric(8, 4) NOT NULL DEFAULT 1;
ALTER TABLE public.dubbing_jobs ADD COLUMN IF NOT EXISTS credit_cost_seconds integer;
CREATE INDEX IF NOT EXISTS user_roles_user_id_idx ON public.user_roles (user_id);
CREATE INDEX IF NOT EXISTS dubbing_jobs_owner_idx ON public.dubbing_jobs(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS dubbing_jobs_one_active ON public.dubbing_jobs(user_id) WHERE status IN ('uploading','queued','preparing','processing','credit_required');

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
CREATE OR REPLACE FUNCTION public.is_admin_actor()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth
AS $$
  SELECT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = (select auth.uid()) AND lower(coalesce(u.email, '')) = 'ayadaayoub834@gmail.com')
    OR public.has_role((select auth.uid()), 'admin');
$$;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dubbing_jobs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.user_credits TO authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT SELECT ON public.dubbing_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_settings TO service_role;
GRANT ALL ON public.user_credits TO service_role;
GRANT ALL ON public.user_roles TO service_role;
GRANT ALL ON public.dubbing_jobs TO service_role;

DROP POLICY IF EXISTS "Users can view their own credits" ON public.user_credits;
CREATE POLICY "Users can view their own credits" ON public.user_credits FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Users cannot insert credits" ON public.user_credits;
CREATE POLICY "Users cannot insert credits" ON public.user_credits FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot update credits" ON public.user_credits;
CREATE POLICY "Users cannot update credits" ON public.user_credits FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot delete credits" ON public.user_credits;
CREATE POLICY "Users cannot delete credits" ON public.user_credits FOR DELETE TO authenticated USING (false);
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;
CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Users cannot insert roles" ON public.user_roles;
CREATE POLICY "Users cannot insert roles" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot update roles" ON public.user_roles;
CREATE POLICY "Users cannot update roles" ON public.user_roles FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot delete roles" ON public.user_roles;
CREATE POLICY "Users cannot delete roles" ON public.user_roles FOR DELETE TO authenticated USING (false);
DROP POLICY IF EXISTS "Users can read own dubbing jobs" ON public.dubbing_jobs;
CREATE POLICY "Users can read own dubbing jobs" ON public.dubbing_jobs FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Users cannot insert dubbing jobs" ON public.dubbing_jobs;
CREATE POLICY "Users cannot insert dubbing jobs" ON public.dubbing_jobs FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot update dubbing jobs" ON public.dubbing_jobs;
CREATE POLICY "Users cannot update dubbing jobs" ON public.dubbing_jobs FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot delete dubbing jobs" ON public.dubbing_jobs;
CREATE POLICY "Users cannot delete dubbing jobs" ON public.dubbing_jobs FOR DELETE TO authenticated USING (false);
DROP POLICY IF EXISTS "Admins can read settings" ON public.app_settings;
CREATE POLICY "Admins can read settings" ON public.app_settings FOR SELECT TO authenticated USING (public.is_admin_actor());
DROP POLICY IF EXISTS "Admins can insert settings" ON public.app_settings;
CREATE POLICY "Admins can insert settings" ON public.app_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin_actor());
DROP POLICY IF EXISTS "Admins can update settings" ON public.app_settings;
CREATE POLICY "Admins can update settings" ON public.app_settings FOR UPDATE TO authenticated USING (public.is_admin_actor()) WITH CHECK (public.is_admin_actor());
DROP POLICY IF EXISTS "Admins can delete settings" ON public.app_settings;
CREATE POLICY "Admins can delete settings" ON public.app_settings FOR DELETE TO authenticated USING (public.is_admin_actor());

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_trial_seconds integer;
BEGIN
  SELECT trial_seconds INTO v_trial_seconds FROM public.app_settings WHERE id = 'default';
  INSERT INTO public.user_credits (user_id, balance_seconds) VALUES (NEW.id, coalesce(v_trial_seconds, 60)) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, CASE WHEN lower(coalesce(NEW.email, '')) = 'ayadaayoub834@gmail.com' THEN 'admin'::public.app_role ELSE 'user'::public.app_role END) ON CONFLICT (user_id, role) DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
INSERT INTO public.user_credits (user_id, balance_seconds) SELECT id, (SELECT trial_seconds FROM public.app_settings WHERE id = 'default') FROM auth.users ON CONFLICT (user_id) DO NOTHING;
INSERT INTO public.user_roles (user_id, role) SELECT id, CASE WHEN lower(coalesce(email, '')) = 'ayadaayoub834@gmail.com' THEN 'admin'::public.app_role ELSE 'user'::public.app_role END FROM auth.users ON CONFLICT (user_id, role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.consume_credits(_seconds integer)
RETURNS TABLE (remaining_seconds integer, unlimited boolean, succeeded boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth
AS $$
DECLARE v_user_id uuid := (select auth.uid()); v_balance integer;
BEGIN
  IF v_user_id IS NULL OR _seconds IS NULL OR _seconds < 1 THEN RAISE EXCEPTION 'Invalid credit request'; END IF;
  SELECT balance_seconds INTO v_balance FROM public.user_credits WHERE user_id = v_user_id;
  IF NOT FOUND THEN INSERT INTO public.user_credits (user_id, balance_seconds) SELECT v_user_id, trial_seconds FROM public.app_settings WHERE id = 'default' RETURNING balance_seconds INTO v_balance; END IF;
  IF public.has_role(v_user_id, 'admin') OR EXISTS (SELECT 1 FROM auth.users WHERE id = v_user_id AND lower(coalesce(email, '')) = 'ayadaayoub834@gmail.com') THEN RETURN QUERY SELECT v_balance, true, true; RETURN; END IF;
  UPDATE public.user_credits SET balance_seconds = balance_seconds - _seconds, updated_at = now() WHERE user_id = v_user_id AND balance_seconds >= _seconds RETURNING balance_seconds INTO v_balance;
  IF FOUND THEN RETURN QUERY SELECT v_balance, false, true; ELSE SELECT balance_seconds INTO v_balance FROM public.user_credits WHERE user_id = v_user_id; RETURN QUERY SELECT v_balance, false, false; END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.finish_dubbing_job(_job_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth
AS $$
DECLARE j public.dubbing_jobs%ROWTYPE; b integer; v_cost integer;
BEGIN
  SELECT * INTO j FROM public.dubbing_jobs WHERE id = _job_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Job not found'; END IF;
  IF j.charged_at IS NOT NULL THEN RETURN true; END IF;
  IF j.status NOT IN ('processing','credit_required') OR j.duration_seconds IS NULL OR j.srt IS NULL OR length(j.srt)=0 THEN RAISE EXCEPTION 'Output not verified'; END IF;
  v_cost := coalesce(j.credit_cost_seconds, greatest(1, ceil(j.duration_seconds * coalesce(j.credit_rate, 1))::integer));
  SELECT balance_seconds INTO b FROM public.user_credits WHERE user_id = j.user_id FOR UPDATE;
  IF NOT (public.has_role(j.user_id, 'admin') OR EXISTS (SELECT 1 FROM auth.users WHERE id = j.user_id AND lower(coalesce(email, '')) = 'ayadaayoub834@gmail.com')) THEN
    IF b IS NULL OR b < v_cost THEN UPDATE public.dubbing_jobs SET status = 'credit_required', credit_cost_seconds = v_cost WHERE id = j.id; RETURN false; END IF;
    UPDATE public.user_credits SET balance_seconds = balance_seconds - v_cost, updated_at = now() WHERE user_id = j.user_id;
  END IF;
  UPDATE public.dubbing_jobs SET status = 'completed', credit_cost_seconds = v_cost, charged_at = now(), error_message = NULL WHERE id = j.id;
  RETURN true;
END;
$$;
CREATE OR REPLACE FUNCTION public.admin_update_user_credits(_user_id uuid, _balance_seconds integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_actor() OR _user_id IS NULL OR _balance_seconds IS NULL OR _balance_seconds < 0 OR _balance_seconds > 100000000 THEN RAISE EXCEPTION 'Not authorized'; END IF;
  INSERT INTO public.user_credits (user_id, balance_seconds) VALUES (_user_id, _balance_seconds) ON CONFLICT (user_id) DO UPDATE SET balance_seconds = excluded.balance_seconds, updated_at = now();
  RETURN true;
END;
$$;
CREATE OR REPLACE FUNCTION public.admin_set_user_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_actor() OR _user_id IS NULL OR _role IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF _role = 'admin' THEN INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'admin') ON CONFLICT (user_id, role) DO NOTHING;
  ELSE IF _user_id = (select auth.uid()) THEN RAISE EXCEPTION 'Cannot remove your own admin role'; END IF; DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'admin'; END IF;
  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.is_admin_actor() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_actor() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.consume_credits(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.consume_credits(integer) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.finish_dubbing_job(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_dubbing_job(uuid) TO service_role;
REVOKE EXECUTE ON FUNCTION public.admin_update_user_credits(uuid, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user_credits(uuid, integer) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, public.app_role) TO authenticated, service_role;

INSERT INTO storage.buckets (id, name, public) VALUES ('dubbing-sources', 'dubbing-sources', false) ON CONFLICT (id) DO UPDATE SET public = false;
DROP POLICY IF EXISTS "Users can upload own dubbing sources" ON storage.objects;
CREATE POLICY "Users can upload own dubbing sources" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'dubbing-sources' AND (storage.foldername(name))[1] = (select auth.uid())::text);
DROP POLICY IF EXISTS "Users can read own dubbing sources" ON storage.objects;
CREATE POLICY "Users can read own dubbing sources" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'dubbing-sources' AND (storage.foldername(name))[1] = (select auth.uid())::text);
DROP POLICY IF EXISTS "Users cannot update dubbing sources" ON storage.objects;
CREATE POLICY "Users cannot update dubbing sources" ON storage.objects FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Users cannot delete dubbing sources" ON storage.objects;
CREATE POLICY "Users cannot delete dubbing sources" ON storage.objects FOR DELETE TO authenticated USING (false);
