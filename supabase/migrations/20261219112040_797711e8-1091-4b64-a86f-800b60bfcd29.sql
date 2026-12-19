CREATE OR REPLACE FUNCTION public.competitive_leaderboard(period_type text, period_start date, as_of timestamp with time zone DEFAULT now(), limit_count integer DEFAULT 300)
 RETURNS TABLE(user_id uuid, username text, avatar_url text, score bigint, games_played bigint, games_won bigint, rank_position bigint, is_bot boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE period_end date;
BEGIN
 IF period_type NOT IN ('weekly','monthly','season') OR period_start IS NULL THEN RAISE EXCEPTION 'Invalid leaderboard period'; END IF;
 period_end:=CASE period_type WHEN 'weekly' THEN period_start+7 WHEN 'monthly' THEN (period_start+interval '1 month')::date ELSE (period_start+interval '4 months')::date END;
 RETURN QUERY WITH humans AS (
 SELECT w.user_id,sum(w.total_score)::bigint score,sum(w.games_played)::bigint played,sum(w.games_won)::bigint won FROM public.weekly_stats w WHERE period_type='weekly' AND w.week_start=period_start AND w.total_score>0 GROUP BY w.user_id
 UNION ALL
 SELECT m.user_id,sum(m.total_score)::bigint,sum(m.games_played)::bigint,sum(m.games_won)::bigint FROM public.monthly_stats m WHERE period_type IN ('monthly','season') AND m.month_start>=period_start AND m.month_start<period_end AND m.total_score>0 GROUP BY m.user_id
 ), combined AS (
 SELECT h.user_id,coalesce(p.username,'Anonim') username,p.avatar_url,h.score,h.played games_played,h.won games_won,false is_bot FROM humans h JOIN public.profiles p ON p.id=h.user_id
 UNION ALL SELECT b.user_id,b.username,b.avatar_url,b.score,b.games_played,b.games_won,true FROM public.leaderboard_bot_totals(period_start,period_end,least(as_of,period_end::timestamp AT TIME ZONE 'Europe/Istanbul')) b
 ), ranked AS (SELECT c.*,row_number() OVER(ORDER BY c.score DESC,c.games_won DESC,c.games_played ASC,c.user_id ASC) pos FROM combined c)
 SELECT r.user_id,r.username,r.avatar_url,r.score,r.games_played,r.games_won,r.pos,r.is_bot FROM ranked r ORDER BY r.pos LIMIT greatest(0,least(limit_count,1000));
END $function$;

CREATE FUNCTION public.get_leaderboard_bot_profile(p_bot_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
 b public.leaderboard_bots%ROWTYPE;
 today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
 h int;
 v_score bigint; v_games bigint; v_wins bigint;
 base_games int; base_wins int;
 words text[] := ARRAY['KELİMELER','ARKADAŞLIK','GÖKYÜZÜ','YILDIZLAR','KARANLIK','DENİZALTI','MASALCI','KİTAPLIK','BAHÇIVAN','SEVGİLER','ÇİÇEKLER','YOLCULUK','DOSTLUK','KALEMLİK','TERAZİ'];
 v_word text;
BEGIN
 IF auth.uid() IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO b FROM public.leaderboard_bots WHERE id=p_bot_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 h := ('x'||substr(md5('profile:'||b.seed),1,7))::bit(28)::int;
 SELECT coalesce(sum(150+e.h%1051),0)::bigint, count(*)::bigint, count(*) FILTER (WHERE e.h%100<52)::bigint
 INTO v_score, v_games, v_wins
 FROM (
  SELECT (('x'||substr(md5(b.seed||':'||d::date||':'||slot),1,7))::bit(28)::int) h,
   d::date+(((('x'||substr(md5('time:'||b.seed||':'||d::date||':'||slot),1,7))::bit(28)::int)%86400)*interval '1 second') event_time
  FROM generate_series(b.simulation_start::timestamp, today::timestamp, interval '1 day') d
  CROSS JOIN generate_series(1,4) slot
  WHERE slot <= (('x'||substr(md5('games:'||b.seed||':'||d::date),1,7))::bit(28)::int)%5
 ) e WHERE e.event_time < (now() AT TIME ZONE 'Europe/Istanbul');
 base_games := h % 420;
 base_wins := (base_games * (40 + (h/420) % 20)) / 100;
 v_games := v_games + base_games;
 v_wins := v_wins + base_wins;
 v_score := v_score + base_games::bigint * (420 + (h/7) % 380);
 v_word := words[1 + (h/11) % array_length(words,1)];
 RETURN jsonb_build_object(
  'id', b.id, 'username', b.username, 'avatar_url', b.avatar_url,
  'total_score', v_score, 'total_games', v_games, 'wins', v_wins, 'losses', v_games - v_wins,
  'win_streak', (('x'||substr(md5('streak:'||b.seed||':'||today),1,7))::bit(28)::int) % 5,
  'longest_word', v_word, 'longest_word_length', char_length(v_word),
  'average_score', CASE WHEN v_games > 0 THEN round(v_score::numeric / v_games, 1) ELSE 0 END,
  'total_words_created', v_games * (7 + (h/13) % 5),
  'rank_points', least(5300, 120 + (h/17) % 3400 + v_wins),
  'random_match_games', v_games,
  'created_at', (b.simulation_start - ((h/19) % 400))::timestamp AT TIME ZONE 'Europe/Istanbul'
 );
END $function$;

REVOKE ALL ON FUNCTION public.get_leaderboard_bot_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_bot_profile(uuid) TO authenticated, service_role;

CREATE FUNCTION public.resolve_bot_friend_requests()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
 v_uid uuid := auth.uid();
 r record; h int;
 v_resolved int := 0; v_pending int := 0;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 FOR r IN
  SELECT f.id, f.created_at, b.id AS bot_id, b.username
  FROM public.friendships f JOIN public.leaderboard_bots b ON b.id=f.friend_id
  WHERE f.user_id=v_uid AND f.status='pending'
  FOR UPDATE OF f
 LOOP
  h := ('x'||substr(md5('friend:'||r.id::text),1,7))::bit(28)::int;
  IF now() < r.created_at + make_interval(secs => 20 + h % 221) THEN
   v_pending := v_pending + 1;
   CONTINUE;
  END IF;
  IF (h/1000) % 100 < 70 THEN
   UPDATE public.friendships SET status='accepted', updated_at=now() WHERE id=r.id;
   INSERT INTO public.notifications(user_id,type,message,related_id,is_read)
   VALUES (v_uid,'friend_request_accepted', r.username||' arkadaşlık davetini kabul etti! 🎉', r.bot_id::text, false);
  ELSE
   DELETE FROM public.friendships WHERE id=r.id;
  END IF;
  v_resolved := v_resolved + 1;
 END LOOP;
 RETURN jsonb_build_object('resolved', v_resolved, 'pending', v_pending);
END $function$;

REVOKE ALL ON FUNCTION public.resolve_bot_friend_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_bot_friend_requests() TO authenticated, service_role;