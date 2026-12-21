ALTER TABLE public.global_chat ADD COLUMN bot_id uuid REFERENCES public.leaderboard_bots(id) ON DELETE CASCADE;
CREATE INDEX global_chat_bot_id_idx ON public.global_chat(bot_id) WHERE bot_id IS NOT NULL;

CREATE FUNCTION public.guard_global_chat_bot_id() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF NEW.bot_id IS NOT NULL AND (NEW.user_id IS NOT NULL OR current_user NOT IN ('service_role','postgres','supabase_admin')) THEN
    RAISE EXCEPTION 'bot_id is reserved' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER trg_global_chat_bot_guard BEFORE INSERT OR UPDATE ON public.global_chat
FOR EACH ROW EXECUTE FUNCTION public.guard_global_chat_bot_id();

CREATE TABLE public.bot_chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode text NOT NULL CHECK (mode IN ('idle','reply')),
  started_at timestamptz NOT NULL DEFAULT now(),
  message_count integer NOT NULL DEFAULT 0
);
CREATE INDEX bot_chat_sessions_started_at_idx ON public.bot_chat_sessions(started_at DESC);
GRANT ALL ON public.bot_chat_sessions TO service_role;
ALTER TABLE public.bot_chat_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role manages bot chat sessions" ON public.bot_chat_sessions
FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION public.plan_bot_chat(p_now timestamptz, p_roll double precision) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_hour integer := extract(hour FROM p_now AT TIME ZONE 'Europe/Istanbul');
  v_user uuid;
  v_at timestamptz;
  v_mode text;
  v_chance double precision;
BEGIN
  IF v_hour < 8 THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM public.bot_chat_sessions WHERE started_at > p_now - interval '3 minutes' AND started_at <= p_now) THEN RETURN NULL; END IF;
  IF (SELECT count(*) FROM public.bot_chat_sessions
      WHERE (started_at AT TIME ZONE 'Europe/Istanbul')::date = (p_now AT TIME ZONE 'Europe/Istanbul')::date) >= 60 THEN RETURN NULL; END IF;
  -- Resmî kelimele yardımcısının mesajları (user_id ve bot_id boş) sessizliği bozmaz.
  SELECT user_id, created_at INTO v_user, v_at FROM public.global_chat
  WHERE created_at <= p_now AND (user_id IS NOT NULL OR bot_id IS NOT NULL)
  ORDER BY created_at DESC LIMIT 1;
  IF v_user IS NOT NULL AND v_at > p_now - interval '6 minutes' THEN
    v_mode := 'reply'; v_chance := 0.6;
  ELSIF v_at IS NULL OR v_at < p_now - interval '10 minutes' THEN
    v_mode := 'idle';
    v_chance := CASE WHEN EXISTS (SELECT 1 FROM public.user_presence WHERE is_online) THEN 0.08 ELSE 0.015 END;
  ELSE
    RETURN NULL;
  END IF;
  RETURN CASE WHEN p_roll < v_chance THEN v_mode END;
END;
$function$;

CREATE FUNCTION public.dispatch_bot_chat() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  ticket text := gen_random_uuid()::text;
  v_mode text;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtext('bot_chat_dispatch')) THEN RETURN; END IF;
  v_mode := public.plan_bot_chat(now(), random());
  IF v_mode IS NULL THEN RETURN; END IF;
  INSERT INTO public.bot_chat_sessions(mode) VALUES (v_mode);
  DELETE FROM public.bot_chat_sessions WHERE started_at < now() - interval '14 days';
  DELETE FROM public.bot_push_tickets WHERE created_at < now() - interval '5 minutes';
  INSERT INTO public.bot_push_tickets(ticket_hash) VALUES (encode(extensions.digest(ticket,'sha256'),'hex'));
  PERFORM net.http_post(
    url := 'https://nnlvtqmuwmrqfinsgvwc.supabase.co/functions/v1/bot-chat-talk',
    headers := jsonb_build_object('Content-Type','application/json','X-Scheduler-Ticket',ticket),
    body := jsonb_build_object('mode', v_mode),
    timeout_milliseconds := 10000
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.plan_bot_chat(timestamptz, double precision), public.dispatch_bot_chat(), public.guard_global_chat_bot_id() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_bot_chat(timestamptz, double precision), public.dispatch_bot_chat() TO service_role;