CREATE TABLE public.bot_chat_actions (
message_id uuid PRIMARY KEY REFERENCES public.global_chat(id) ON DELETE CASCADE,
user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
bot_id uuid NOT NULL REFERENCES public.leaderboard_bots(id),
action text NOT NULL, room_id uuid REFERENCES public.game_rooms(id) ON DELETE SET NULL,
notification_id uuid REFERENCES public.notifications(id) ON DELETE SET NULL,
result text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.bot_chat_actions TO authenticated;
GRANT ALL ON public.bot_chat_actions TO service_role;
ALTER TABLE public.bot_chat_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_bot_chat_actions ON public.bot_chat_actions FOR SELECT TO authenticated USING(auth.uid()=user_id);
CREATE POLICY service_bot_chat_actions ON public.bot_chat_actions FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE INDEX bot_chat_actions_user_idx ON public.bot_chat_actions(user_id);
CREATE INDEX bot_chat_actions_bot_idx ON public.bot_chat_actions(bot_id);
CREATE INDEX bot_chat_actions_room_idx ON public.bot_chat_actions(room_id);
CREATE INDEX bot_chat_actions_notification_idx ON public.bot_chat_actions(notification_id);
CREATE FUNCTION public.touch_bot_chat_action() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at:=now(); RETURN NEW; END; $$;
CREATE TRIGGER touch_bot_chat_action BEFORE UPDATE ON public.bot_chat_actions FOR EACH ROW EXECUTE FUNCTION public.touch_bot_chat_action();
CREATE FUNCTION public.perform_bot_chat_action(p_message_id uuid,p_bot_id uuid,p_action text,p_code text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.global_chat%ROWTYPE; b public.leaderboard_bots%ROWTYPE; p public.profiles%ROWTYPE; r public.game_rooms%ROWTYPE; existing public.bot_chat_actions%ROWTYPE; outcome text; nid uuid;
BEGIN
IF p_action NOT IN ('invite','join') THEN RAISE EXCEPTION 'Invalid action'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(p_message_id::text,0));
SELECT * INTO existing FROM public.bot_chat_actions WHERE message_id=p_message_id;
IF FOUND THEN RETURN jsonb_build_object('result',existing.result,'duplicate',true); END IF;
SELECT * INTO m FROM public.global_chat WHERE id=p_message_id AND user_id IS NOT NULL AND bot_id IS NULL AND NOT coalesce(is_deleted,false) AND created_at>now()-interval '6 minutes';
IF NOT FOUND THEN RETURN jsonb_build_object('result','expired'); END IF;
SELECT * INTO b FROM public.leaderboard_bots WHERE id=p_bot_id;
IF NOT FOUND THEN RETURN jsonb_build_object('result','unavailable'); END IF;
PERFORM pg_advisory_xact_lock(hashtextextended('bot-chat-user:'||m.user_id::text,0));
SELECT * INTO p FROM public.profiles WHERE id=m.user_id;
IF NOT FOUND OR p.banned_until>now() THEN outcome:='unavailable';
ELSIF NOT coalesce(p.accepts_game_invites,true) THEN outcome:='invites_disabled';
ELSIF NOT (coalesce(p.game_credits,0)+coalesce(p.bonus_credits,0)>0 OR p.premium_until>now() OR p.unlimited_lives_until>now()) THEN outcome:='no_credit';
ELSIF EXISTS(SELECT 1 FROM public.bot_chat_actions WHERE user_id=m.user_id AND result IN ('invited','joined') AND created_at>now()-interval '25 seconds') THEN outcome:='recent';
ELSIF p_action='invite' THEN
  IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id=m.user_id AND type='room_invite' AND related_id='bot:'||b.id::text AND created_at>now()-interval '5 minutes' AND NOT coalesce(is_read,false)) THEN outcome:='recent';
  ELSE INSERT INTO public.notifications(user_id,type,message,related_id,is_read) VALUES(m.user_id,'room_invite',b.username||' seni oyuna davet ediyor!','bot:'||b.id::text,false) RETURNING id INTO nid; outcome:='invited'; END IF;
ELSE
  IF p_code IS NULL OR p_code !~ '^[A-Z0-9]{6}$' OR strpos(upper(m.message),p_code)=0 THEN outcome:='invalid_code';
  ELSE
    SELECT * INTO r FROM public.game_rooms WHERE room_code=p_code AND host_id=m.user_id AND game_mode='private-room' ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN outcome:='room_not_owned';
    ELSIF r.status<>'waiting' OR r.countdown_started_at IS NOT NULL OR r.created_at<now()-interval '30 minutes' THEN outcome:='room_closed';
    ELSIF NOT EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=r.id AND user_id=m.user_id AND NOT coalesce(is_bot,false)) THEN outcome:='host_missing';
    ELSIF EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=r.id AND (is_bot OR user_id<>m.user_id)) OR (SELECT count(*) FROM public.game_participants WHERE room_id=r.id)>=coalesce(r.max_players,2) THEN outcome:='room_full';
    ELSE INSERT INTO public.game_participants(room_id,user_id,score,is_bot,is_ready) VALUES(r.id,NULL,0,true,true); outcome:='joined'; END IF;
  END IF;
END IF;
INSERT INTO public.bot_chat_actions(message_id,user_id,bot_id,action,room_id,notification_id,result) VALUES(m.id,m.user_id,b.id,p_action,r.id,nid,outcome);
RETURN jsonb_build_object('result',outcome,'duplicate',false);
END; $$;
REVOKE ALL ON FUNCTION public.perform_bot_chat_action(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.perform_bot_chat_action(uuid,uuid,text,text) TO service_role;