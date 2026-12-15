CREATE OR REPLACE FUNCTION public.accept_rematch_request(p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  -- Prefer an already accepted room, otherwise the earliest valid request.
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

  -- Both players have explicitly consented: sender via request, receiver via this call.
  IF NOT EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=v_room.id AND user_id=v_user) THEN
    INSERT INTO public.game_participants(room_id,user_id,score,is_bot,is_ready) VALUES(v_room.id,v_user,0,false,true);
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=v_room.id AND user_id=v_opponent) THEN
    INSERT INTO public.game_participants(room_id,user_id,score,is_bot,is_ready) VALUES(v_room.id,v_opponent,0,false,true);
  END IF;
  UPDATE public.game_participants SET is_ready=true WHERE room_id=v_room.id AND user_id IN(v_user,v_opponent);

  -- Keep request IDs for in-flight clients; all point at the same canonical room.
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
$$;

CREATE OR REPLACE FUNCTION public.send_rematch_request(p_opponent_id uuid,p_game_type text,p_grid text[],p_visible_request_id uuid DEFAULT NULL,p_dismissed_request_ids uuid[] DEFAULT '{}'::uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_req public.rematch_requests%ROWTYPE;
  v_room public.game_rooms%ROWTYPE;
  v_result jsonb;
  v_code text;
  v_request_id uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE='42501'; END IF;
  IF p_opponent_id IS NULL OR p_opponent_id=v_user OR p_game_type IS NULL OR p_game_type NOT IN('timed','score') THEN
    RAISE EXCEPTION 'Invalid rematch';
  END IF;
  IF cardinality(p_grid) IS DISTINCT FROM 16 OR array_ndims(p_grid) IS DISTINCT FROM 1
    OR EXISTS(SELECT 1 FROM unnest(p_grid) l WHERE l IS NULL OR l !~ '^[A-ZÇĞİÖŞÜ]$') THEN
    RAISE EXCEPTION 'Invalid grid';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rematch:' || LEAST(v_user::text,p_opponent_id::text) || ':' || GREATEST(v_user::text,p_opponent_id::text),0));
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=v_user AND (
    COALESCE(game_credits,0)+COALESCE(bonus_credits,0)>=1 OR premium_until>now() OR unlimited_lives_until>now())) THEN
    RAISE EXCEPTION 'Yetersiz oyun hakkı' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_opponent_id) THEN RAISE EXCEPTION 'Invalid opponent'; END IF;
  IF EXISTS(SELECT 1 FROM public.rematch_opt_outs WHERE user_id=p_opponent_id AND opt_out_until>now() AND updated_at>now()-interval '30 seconds') THEN
    RAISE EXCEPTION 'Rakibiniz oyunu terk etti';
  END IF;

  -- Network retries must return an already matched room, never create another one.
  SELECT r.* INTO v_req FROM public.rematch_requests r JOIN public.game_rooms g ON g.room_code=r.room_code
  WHERE ((r.from_user_id=v_user AND r.to_user_id=p_opponent_id) OR (r.from_user_id=p_opponent_id AND r.to_user_id=v_user))
    AND r.status='accepted' AND r.created_at>=now()-interval '30 seconds'
    AND g.status IN('waiting','active') AND g.finished_at IS NULL
    AND EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=g.id AND user_id=v_user)
    AND EXISTS(SELECT 1 FROM public.game_participants WHERE room_id=g.id AND user_id=p_opponent_id)
  ORDER BY r.created_at,r.id LIMIT 1;
  IF v_req.id IS NOT NULL THEN
    SELECT * INTO v_room FROM public.game_rooms WHERE room_code=v_req.room_code;
    RETURN jsonb_build_object('matched',true,'room_id',v_room.id,'room_code',v_room.room_code,'game_type',v_req.game_type,'request_id',v_req.id);
  END IF;

  -- Honor explicitly dismissed requests without treating normal network delay as rejection.
  UPDATE public.rematch_requests SET status='rejected',responded_at=now()
  WHERE from_user_id=p_opponent_id AND to_user_id=v_user AND status='pending'
    AND id=ANY(COALESCE(p_dismissed_request_ids,'{}'::uuid[]));
  FOR v_req IN SELECT * FROM public.rematch_requests
    WHERE from_user_id=p_opponent_id AND to_user_id=v_user AND status='pending'
      AND created_at>=now()-interval '30 seconds' ORDER BY created_at,id
  LOOP
    v_result:=public.accept_rematch_request(v_req.id);
    IF v_result->>'status' IN('accepted','already_matched') THEN
      SELECT * INTO v_room FROM public.game_rooms WHERE id=(v_result->>'room_id')::uuid;
      RETURN v_result || jsonb_build_object('matched',true,'room_code',v_room.room_code);
    END IF;
  END LOOP;

  -- A repeated tap reuses the sender's pending request and its grid.
  SELECT r.* INTO v_req FROM public.rematch_requests r JOIN public.game_rooms g ON g.room_code=r.room_code
  WHERE r.from_user_id=v_user AND r.to_user_id=p_opponent_id AND r.status='pending'
    AND r.created_at>=now()-interval '30 seconds' AND g.status='waiting' AND g.host_id=v_user
  ORDER BY r.created_at,r.id LIMIT 1;
  IF v_req.id IS NOT NULL THEN
    SELECT * INTO v_room FROM public.game_rooms WHERE room_code=v_req.room_code;
    RETURN jsonb_build_object('matched',false,'room_id',v_room.id,'room_code',v_room.room_code,'game_type',v_req.game_type,'request_id',v_req.id);
  END IF;

  LOOP
    v_code:=upper(substr(md5(gen_random_uuid()::text),1,6));
    BEGIN
      INSERT INTO public.game_rooms(game_mode,game_type_new,host_id,room_code,current_grid,status,max_score,time_limit)
      VALUES('private-room-'||p_game_type,p_game_type,v_user,v_code,p_grid,'waiting',CASE WHEN p_game_type='score' THEN 500 ELSE 100 END,CASE WHEN p_game_type='timed' THEN 120 ELSE 0 END)
      RETURNING * INTO v_room;
      EXIT;
    EXCEPTION WHEN unique_violation THEN CONTINUE;
    END;
  END LOOP;
  INSERT INTO public.game_participants(room_id,user_id,score,is_bot,is_ready) VALUES(v_room.id,v_user,0,false,true);
  INSERT INTO public.rematch_requests(room_code,from_user_id,to_user_id,status,game_type)
    VALUES(v_code,v_user,p_opponent_id,'pending',p_game_type) RETURNING id INTO v_request_id;
  RETURN jsonb_build_object('matched',false,'room_id',v_room.id,'room_code',v_code,'game_type',p_game_type,'request_id',v_request_id);
END;
$$;
REVOKE ALL ON FUNCTION public.accept_rematch_request(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.send_rematch_request(uuid,text,text[],uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.accept_rematch_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_rematch_request(uuid,text,text[],uuid,uuid[]) TO authenticated;
COMMENT ON FUNCTION public.accept_rematch_request(uuid) IS 'Intentional authenticated SECURITY DEFINER API: auth.uid receiver check, pair transaction lock, current play access, explicit pair consent and room membership validation. Caller cannot act for arbitrary users.';
COMMENT ON FUNCTION public.send_rematch_request(uuid,text,text[],uuid,uuid[]) IS 'Intentional authenticated SECURITY DEFINER API: authenticated caller only, current play access and opt-out validation, pair transaction lock; accepts only requests targeted at caller and reuses their shared grid.';