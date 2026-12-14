CREATE INDEX IF NOT EXISTS rematch_requests_pair_status_idx
  ON public.rematch_requests (from_user_id, to_user_id, status, created_at);

CREATE OR REPLACE FUNCTION public.send_rematch_request(
  p_opponent_id uuid,
  p_game_type text,
  p_grid text[],
  p_visible_request_id uuid DEFAULT NULL,
  p_dismissed_request_ids uuid[] DEFAULT '{}'::uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_req public.rematch_requests%ROWTYPE;
  v_room public.game_rooms%ROWTYPE;
  v_code text;
  v_request_id uuid;
  v_attempt integer := 0;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_opponent_id IS NULL OR p_opponent_id = v_user THEN
    RAISE EXCEPTION 'Invalid opponent';
  END IF;
  IF p_game_type NOT IN ('timed', 'score') THEN
    RAISE EXCEPTION 'Invalid game type';
  END IF;
  IF p_grid IS NULL OR array_length(p_grid, 1) IS DISTINCT FROM 16 THEN
    RAISE EXCEPTION 'Invalid grid';
  END IF;

  -- Aynı oyuncu çifti için tüm rematch işlemleri sırayla çalışır.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      'rematch:' || LEAST(v_user::text, p_opponent_id::text) || ':' || GREATEST(v_user::text, p_opponent_id::text),
      0
    )
  );

  -- Rakibin bana gönderdiği taze bekleyen istekler
  FOR v_req IN
    SELECT * FROM public.rematch_requests
    WHERE from_user_id = p_opponent_id
      AND to_user_id = v_user
      AND status = 'pending'
      AND created_at >= now() - interval '30 seconds'
    ORDER BY created_at ASC, id ASC
  LOOP
    IF v_req.id = ANY (COALESCE(p_dismissed_request_ids, '{}'::uuid[]))
       OR (v_req.id IS DISTINCT FROM p_visible_request_id AND v_req.created_at < now() - interval '3 seconds') THEN
      UPDATE public.rematch_requests
      SET status = 'rejected', responded_at = now()
      WHERE id = v_req.id;
      CONTINUE;
    END IF;

    SELECT * INTO v_room FROM public.game_rooms
    WHERE room_code = v_req.room_code AND status IN ('waiting', 'active') AND finished_at IS NULL;

    IF v_room.id IS NULL THEN
      UPDATE public.rematch_requests
      SET status = 'rejected', responded_at = now()
      WHERE id = v_req.id;
      CONTINUE;
    END IF;

    -- Kendi bekleyen isteklerimi ve boş bekleme odalarımı kaldır
    WITH removed AS (
      DELETE FROM public.rematch_requests
      WHERE from_user_id = v_user AND to_user_id = p_opponent_id AND status = 'pending'
      RETURNING room_code
    )
    DELETE FROM public.game_rooms g
    USING removed r
    WHERE g.room_code = r.room_code AND g.host_id = v_user AND g.status = 'waiting';

    IF NOT EXISTS (
      SELECT 1 FROM public.game_participants WHERE room_id = v_room.id AND user_id = v_user
    ) THEN
      INSERT INTO public.game_participants (room_id, user_id, score, is_bot, is_ready)
      VALUES (v_room.id, v_user, 0, false, true);
    END IF;

    UPDATE public.rematch_requests
    SET status = 'accepted', responded_at = now()
    WHERE id = v_req.id;

    UPDATE public.game_participants
    SET is_ready = true
    WHERE room_id = v_room.id AND user_id = v_user;

    RETURN jsonb_build_object(
      'matched', true,
      'room_id', v_room.id,
      'room_code', v_room.room_code,
      'game_type', CASE WHEN v_room.game_mode LIKE '%score%' THEN 'score' ELSE 'timed' END,
      'request_id', v_req.id
    );
  END LOOP;

  -- Karşı istek yok: kendi eski isteklerimi temizle, yeni oda ve istek oluştur
  WITH removed AS (
    DELETE FROM public.rematch_requests
    WHERE from_user_id = v_user AND to_user_id = p_opponent_id AND status = 'pending'
    RETURNING room_code
  )
  DELETE FROM public.game_rooms g
  USING removed r
  WHERE g.room_code = r.room_code AND g.host_id = v_user AND g.status = 'waiting';

  LOOP
    v_attempt := v_attempt + 1;
    v_code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.game_rooms WHERE room_code = v_code);
    IF v_attempt >= 10 THEN
      RAISE EXCEPTION 'Could not allocate room code';
    END IF;
  END LOOP;

  INSERT INTO public.game_rooms (game_mode, game_type_new, host_id, room_code, current_grid, status, max_score, time_limit)
  VALUES (
    'private-room-' || p_game_type,
    p_game_type,
    v_user,
    v_code,
    p_grid,
    'waiting',
    CASE WHEN p_game_type = 'score' THEN 500 ELSE 100 END,
    CASE WHEN p_game_type = 'timed' THEN 120 ELSE 0 END
  )
  RETURNING * INTO v_room;

  INSERT INTO public.game_participants (room_id, user_id, score, is_bot, is_ready)
  VALUES (v_room.id, v_user, 0, false, true);

  INSERT INTO public.rematch_requests (room_code, from_user_id, to_user_id, status, game_type)
  VALUES (v_code, v_user, p_opponent_id, 'pending', p_game_type)
  RETURNING id INTO v_request_id;

  RETURN jsonb_build_object(
    'matched', false,
    'room_id', v_room.id,
    'room_code', v_code,
    'game_type', p_game_type,
    'request_id', v_request_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_rematch_request(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_req public.rematch_requests%ROWTYPE;
  v_mine public.rematch_requests%ROWTYPE;
  v_room public.game_rooms%ROWTYPE;
  v_opponent uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_req FROM public.rematch_requests WHERE id = p_request_id;
  IF v_req.id IS NULL THEN
    RETURN jsonb_build_object('status', 'expired');
  END IF;
  IF v_req.to_user_id IS DISTINCT FROM v_user OR v_req.from_user_id IS NULL THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  v_opponent := v_req.from_user_id;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      'rematch:' || LEAST(v_user::text, v_opponent::text) || ':' || GREATEST(v_user::text, v_opponent::text),
      0
    )
  );

  -- Kilit alındıktan sonra güncel durumu oku
  SELECT * INTO v_req FROM public.rematch_requests WHERE id = p_request_id;

  -- Rakip benim isteğimi az önce kabul ettiyse o oda geçerlidir
  SELECT * INTO v_mine FROM public.rematch_requests
  WHERE from_user_id = v_user
    AND to_user_id = v_opponent
    AND status = 'accepted'
    AND responded_at >= now() - interval '30 seconds'
  ORDER BY responded_at DESC
  LIMIT 1;

  IF v_mine.id IS NOT NULL THEN
    SELECT * INTO v_room FROM public.game_rooms
    WHERE room_code = v_mine.room_code AND status IN ('waiting', 'active') AND finished_at IS NULL;

    IF v_room.id IS NOT NULL THEN
      IF v_req.id IS NOT NULL AND v_req.status = 'pending' THEN
        UPDATE public.rematch_requests
        SET status = 'rejected', responded_at = now()
        WHERE id = v_req.id;
      END IF;

      UPDATE public.game_participants
      SET is_ready = true
      WHERE room_id = v_room.id AND user_id = v_user;

      RETURN jsonb_build_object(
        'status', 'already_matched',
        'room_id', v_room.id,
        'game_type', CASE WHEN v_room.game_mode LIKE '%score%' THEN 'score' ELSE 'timed' END,
        'request_id', v_mine.id
      );
    END IF;
  END IF;

  IF v_req.id IS NULL OR v_req.status <> 'pending' OR v_req.created_at < now() - interval '30 seconds' THEN
    IF v_req.id IS NOT NULL AND v_req.status = 'pending' THEN
      UPDATE public.rematch_requests
      SET status = 'rejected', responded_at = now()
      WHERE id = v_req.id;
    END IF;
    RETURN jsonb_build_object('status', 'expired');
  END IF;

  SELECT * INTO v_room FROM public.game_rooms
  WHERE room_code = v_req.room_code AND status IN ('waiting', 'active') AND finished_at IS NULL;

  IF v_room.id IS NULL THEN
    UPDATE public.rematch_requests
    SET status = 'rejected', responded_at = now()
    WHERE id = v_req.id;
    RETURN jsonb_build_object('status', 'room_missing');
  END IF;

  -- Karşılıklı istek kaldıysa benimkini ve boş bekleme odamı kaldır
  WITH removed AS (
    DELETE FROM public.rematch_requests
    WHERE from_user_id = v_user AND to_user_id = v_opponent AND status = 'pending'
    RETURNING room_code
  )
  DELETE FROM public.game_rooms g
  USING removed r
  WHERE g.room_code = r.room_code AND g.host_id = v_user AND g.status = 'waiting';

  IF NOT EXISTS (
    SELECT 1 FROM public.game_participants WHERE room_id = v_room.id AND user_id = v_user
  ) THEN
    INSERT INTO public.game_participants (room_id, user_id, score, is_bot, is_ready)
    VALUES (v_room.id, v_user, 0, false, true);
  END IF;

  UPDATE public.rematch_requests
  SET status = 'accepted', responded_at = now()
  WHERE id = v_req.id;

  UPDATE public.game_participants
  SET is_ready = true
  WHERE room_id = v_room.id AND user_id = v_user;

  RETURN jsonb_build_object(
    'status', 'accepted',
    'room_id', v_room.id,
    'game_type', CASE WHEN v_room.game_mode LIKE '%score%' THEN 'score' ELSE 'timed' END,
    'request_id', v_req.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.send_rematch_request(uuid, text, text[], uuid, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_rematch_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_rematch_request(uuid, text, text[], uuid, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_rematch_request(uuid) TO authenticated;