CREATE OR REPLACE FUNCTION public.plan_bot_chat(p_now timestamptz, p_roll double precision) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_hour integer := extract(hour FROM p_now AT TIME ZONE 'Europe/Istanbul');
  v_user uuid;
  v_at timestamptz;
  v_mode text;
  v_chance double precision;
  v_gap interval;
  v_cap integer;
BEGIN
  IF v_hour < 8 THEN RETURN NULL; END IF;
  -- Resmî kelimele yardımcısının mesajları (user_id ve bot_id boş) sessizliği bozmaz.
  SELECT user_id, created_at INTO v_user, v_at FROM public.global_chat
  WHERE created_at <= p_now AND (user_id IS NOT NULL OR bot_id IS NOT NULL)
  ORDER BY created_at DESC LIMIT 1;
  IF v_user IS NOT NULL AND v_at > p_now - interval '6 minutes' THEN
    v_mode := 'reply'; v_chance := 0.85; v_gap := interval '25 seconds'; v_cap := 300;
  ELSIF v_at IS NULL OR v_at < p_now - interval '10 minutes' THEN
    v_mode := 'idle'; v_gap := interval '3 minutes'; v_cap := 60;
    -- Beş dakikalık kontrol başına: biri çevrimiçiyken ortalama 15 dakikada, kimse yokken 70 dakikada bir muhabbet.
    v_chance := CASE WHEN EXISTS (SELECT 1 FROM public.user_presence WHERE is_online) THEN 0.35 ELSE 0.07 END;
  ELSE
    RETURN NULL;
  END IF;
  -- Oyuncuyla karşılıklı konuşma akıcı kalsın diye karşılıklar arası bekleme kısadır.
  IF EXISTS (SELECT 1 FROM public.bot_chat_sessions WHERE started_at <= p_now AND started_at > p_now - v_gap) THEN RETURN NULL; END IF;
  IF (SELECT count(*) FROM public.bot_chat_sessions
      WHERE mode = v_mode AND (started_at AT TIME ZONE 'Europe/Istanbul')::date = (p_now AT TIME ZONE 'Europe/Istanbul')::date) >= v_cap THEN RETURN NULL; END IF;
  RETURN CASE WHEN p_roll < v_chance THEN v_mode END;
END;
$function$;