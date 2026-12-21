DO $schedule$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.plan_bot_chat(timestamptz,double precision)'::regprocedure);
 definition:=replace(definition,'v_cap integer;','v_cap integer; v_game_request boolean := false;');
 definition:=replace(definition,'IF v_user IS NOT NULL AND v_at > p_now', $insert$SELECT g.user_id,g.created_at INTO v_user,v_at FROM public.global_chat g
 WHERE g.user_id IS NOT NULL AND g.bot_id IS NULL AND NOT coalesce(g.is_deleted,false)
 AND g.created_at<=p_now AND g.created_at>p_now-interval '6 minutes'
 AND (g.message ~* '(davet.*(gönder|gonder|yolla| at)|(özel |ozel )?oda(yı|yi)? aç|[A-Za-z0-9]*[0-9][A-Za-z0-9]{5}|kod[u]? *[:=]? *[A-Za-z0-9]{6})')
 AND NOT EXISTS(SELECT 1 FROM public.bot_chat_actions a WHERE a.message_id=g.id)
 AND NOT EXISTS(SELECT 1 FROM public.global_chat later WHERE later.user_id=g.user_id AND later.created_at>g.created_at AND later.created_at<=p_now)
 ORDER BY g.created_at DESC LIMIT 1;
 v_game_request:=FOUND;
 IF NOT v_game_request THEN
 SELECT user_id,created_at INTO v_user,v_at FROM public.global_chat WHERE created_at<=p_now AND (user_id IS NOT NULL OR bot_id IS NOT NULL) ORDER BY created_at DESC LIMIT 1;
 END IF;
 IF v_user IS NOT NULL AND v_at > p_now$insert$);
 definition:=replace(definition,'v_chance := 0.85;','v_chance := CASE WHEN v_game_request THEN 1 ELSE 0.85 END;');
 EXECUTE definition;
END; $schedule$;