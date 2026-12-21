CREATE OR REPLACE FUNCTION public.accept_rematch_request(p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_req public.rematch_requests%ROWTYPE;
  v_chosen public.rematch_requests%ROWTYPE;
  v_room public.game_rooms%ROWTYPE;
  v_opponent uuid;
  v_old_codes text[];
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_req FROM public.rematch_requests WHERE id=p_request_id;
  IF v_req.id IS NULL THEN RETURN jsonb_build_object('status','expired'); END IF;
  IF v_req.to_user_id IS DISTINCT FROM v_user OR v_req.from_user_id IS NULL THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501';
  END IF;
  v_opponent := v_req.from_user_id;
  PERFORM pg_advisory_xact_lock(hashtextextended('rematch:' || LEAST(v_user::text,v_opponent::text) || ':' || GREATEST(v_user::text,v_opponent::text),0));
  SELECT * INTO v_req FROM public.rematch_requests WHERE id=p_request_id FOR UPDATE;
  IF v_req.id IS NULL OR v_req.status NOT IN ('pending','accepted')
     OR v_req.created_at IS NULL OR v_req.created_at < now()-interval '30 seconds' THEN
    RETURN jsonb_build_object('status','expired');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=v_user AND (
      COALESCE(game_credits,0)+COALESCE(bonus_credits,0)>=1
      OR premium_until>now() OR unlimited_lives_until>now())) THEN
    RAISE EXCEPTION 'Yetersiz oyun hakkı' USING ERRCODE='42501';
  END IF;
  SELECT r.* INTO v_chosen FROM public.rematch_requests r
  JOIN public.game_rooms g ON g.room_code=r.room_code
  WHERE ((r.from_user_id=v_user AND r.to_user_id=v_opponent) OR (r.from_user_id=v_opponent AND r.to_user_id=v_user))
    AND r.status IN ('pending','accepted') AND r.created_at>=now()-interval '30 seconds'
    AND g.status IN ('waiting','active') AND g.finished_at IS NULL
    AND g.game_mode='private-room-'||r.game_type
    AND (g.host_id=r.from_user_id OR r.status='accepted')
    AND EXISTS(SELECT 1 FROM public.game_participants p WHERE p.room_id=g.id AND p.user_id=r.from_user_id AND p.is_bot=false)
    AND NOT EXISTS(SELECT 1 FROM public.game_participants p WHERE p.room_id=g.id AND (p.is_bot IS DISTINCT FROM false OR p.user_id IS NULL OR p.user_id NOT IN(v_user,v_opponent)))
  ORDER BY (r.status='accepted') DESC, r.created_at, r.id LIMIT 1;
  IF v_chosen.id IS NULL THEN RETURN jsonb_build_object('status','room_missing'); END IF;
  SELECT * INTO v_room FROM public.game_rooms WHERE room_code=v_chosen.room_code FOR UPDATE;
  SELECT array_agg(DISTINCT room_code) INTO v_old_codes FROM public.rematch_requests
  WHERE ((from_user_id=v_user AND to_user_id=v_opponent) OR (from_user_id=v_opponent AND to_user_id=v_user))
    AND status='pending' AND room_code<>v_room.room_code;
  IF NOT EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=v_room.id AND user_id=v_user) THEN
    INSERT INTO public.game_participants(room_id,user_id,score,is_bot,is_ready) VALUES(v_room.id,v_user,0,false,true);
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=v_room.id AND user_id=v_opponent) THEN
    INSERT INTO public.game_participants(room_id,user_id,score,is_bot,is_ready) VALUES(v_room.id,v_opponent,0,false,true);
  END IF;
  -- Publish the canonical player identities in the same transaction, before readiness starts countdown.
  -- Rematch skips closeFullRoom/start_game_countdown, which normally populate these columns.
  UPDATE public.game_rooms SET player1_id=v_chosen.from_user_id, player2_id=v_chosen.to_user_id
  WHERE id=v_room.id AND (player1_id IS DISTINCT FROM v_chosen.from_user_id OR player2_id IS DISTINCT FROM v_chosen.to_user_id);
  UPDATE public.game_participants SET is_ready=true WHERE room_id=v_room.id AND user_id IN(v_user,v_opponent);
  UPDATE public.rematch_requests SET status='accepted', responded_at=now(), room_code=v_room.room_code
  WHERE ((from_user_id=v_user AND to_user_id=v_opponent) OR (from_user_id=v_opponent AND to_user_id=v_user))
    AND status='pending' AND created_at>=now()-interval '30 seconds';
  DELETE FROM public.game_rooms g WHERE g.room_code=ANY(COALESCE(v_old_codes,'{}'::text[]))
    AND g.id<>v_room.id AND g.status='waiting' AND g.countdown_started_at IS NULL AND g.host_id IN(v_user,v_opponent)
    AND (SELECT count(*) FROM public.game_participants p WHERE p.room_id=g.id)<=1
    AND NOT EXISTS(SELECT 1 FROM public.game_words w WHERE w.room_id=g.id)
    AND NOT EXISTS(SELECT 1 FROM public.game_history h WHERE h.room_id=g.id);
  RETURN jsonb_build_object('status',CASE WHEN v_chosen.from_user_id=v_user THEN 'already_matched' ELSE 'accepted' END,
    'room_id',v_room.id,'game_type',v_chosen.game_type,'request_id',v_chosen.id);
END;
$function$;
REVOKE ALL ON FUNCTION public.accept_rematch_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_rematch_request(uuid) TO authenticated;