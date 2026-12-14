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
    -- İstek kaldırılmış: rakip bizim isteğimizi az önce kabul ettiyse o odaya gir
    SELECT * INTO v_mine FROM public.rematch_requests
    WHERE from_user_id = v_user
      AND status = 'accepted'
      AND responded_at >= now() - interval '30 seconds'
    ORDER BY responded_at DESC
    LIMIT 1;

    IF v_mine.id IS NOT NULL THEN
      SELECT * INTO v_room FROM public.game_rooms
      WHERE room_code = v_mine.room_code AND status IN ('waiting', 'active') AND finished_at IS NULL;

      IF v_room.id IS NOT NULL THEN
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