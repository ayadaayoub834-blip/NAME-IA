CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_credits (
  user_id uuid PRIMARY KEY,
  balance_seconds integer NOT NULL DEFAULT 60 CHECK (balance_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_credits TO authenticated;
GRANT ALL ON public.user_credits TO service_role;
ALTER TABLE public.user_credits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own credits"
ON public.user_credits FOR SELECT TO authenticated
USING (user_id = (select auth.uid()));

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE INDEX user_roles_user_id_idx ON public.user_roles (user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE roles && ARRAY['public', 'anon']::name[] AND concat(qual, ' ', with_check) ~ '(^|[^A-Za-z0-9_.]|public\.)has_role\(') THEN
    RAISE EXCEPTION 'a policy that calls has_role still applies to anon: add to authenticated before this revoke';
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "Users can view their own roles"
ON public.user_roles FOR SELECT TO authenticated
USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_credits (user_id, balance_seconds)
  VALUES (NEW.id, 60)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.user_credits (user_id, balance_seconds)
SELECT id, 60 FROM auth.users
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'user' FROM auth.users
ON CONFLICT (user_id, role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.consume_credits(_seconds integer)
RETURNS TABLE (remaining_seconds integer, unlimited boolean, succeeded boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := (select auth.uid());
  v_balance integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF _seconds IS NULL OR _seconds < 1 THEN
    RAISE EXCEPTION 'Credit cost must be at least one second';
  END IF;

  SELECT uc.balance_seconds INTO v_balance
  FROM public.user_credits uc
  WHERE uc.user_id = v_user_id;

  IF NOT FOUND THEN
    INSERT INTO public.user_credits (user_id, balance_seconds)
    VALUES (v_user_id, 60)
    RETURNING balance_seconds INTO v_balance;
  END IF;

  IF (select public.has_role(v_user_id, 'admin')) THEN
    RETURN QUERY SELECT v_balance, true, true;
    RETURN;
  END IF;

  UPDATE public.user_credits uc
  SET balance_seconds = uc.balance_seconds - _seconds,
      updated_at = now()
  WHERE uc.user_id = v_user_id
    AND uc.balance_seconds >= _seconds
  RETURNING uc.balance_seconds INTO v_balance;

  IF FOUND THEN
    RETURN QUERY SELECT v_balance, false, true;
  ELSE
    SELECT uc.balance_seconds INTO v_balance
    FROM public.user_credits uc
    WHERE uc.user_id = v_user_id;
    RETURN QUERY SELECT v_balance, false, false;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_credits(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.consume_credits(integer) TO authenticated, service_role;