CREATE OR REPLACE FUNCTION public.leaderboard_bot_activity(p_seed integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT 5 + (95 * power(((('x'||substr(md5('activity:'||p_seed),1,7))::bit(28)::int) % 100) / 99.0, 3))::int;
$$;
REVOKE ALL ON FUNCTION public.leaderboard_bot_activity(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leaderboard_bot_activity(integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.leaderboard_bot_totals(period_start date, period_end date, as_of timestamp with time zone DEFAULT now())
 RETURNS TABLE(user_id uuid, username text, avatar_url text, score bigint, games_played bigint, games_won bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
WITH events AS (
 SELECT b.id,b.username,b.avatar_url,(('x'||substr(md5(b.seed||':'||d::date||':'||slot),1,7))::bit(28)::int) h,
 d::date+(((('x'||substr(md5('time:'||b.seed||':'||d::date||':'||slot),1,7))::bit(28)::int)%86400)*interval '1 second') event_time
 FROM public.leaderboard_bots b
 CROSS JOIN LATERAL generate_series(greatest(period_start,b.simulation_start)::timestamp,least(period_end-1,(as_of AT TIME ZONE 'Europe/Istanbul')::date)::timestamp,interval '1 day') d
 CROSS JOIN generate_series(1,4) slot
 WHERE b.created_at<=as_of AND slot <= (('x'||substr(md5('games:'||b.seed||':'||d::date),1,7))::bit(28)::int)%5
 AND (('x'||substr(md5('day:'||b.seed||':'||d::date),1,7))::bit(28)::int)%100 < public.leaderboard_bot_activity(b.seed)
)
SELECT id,username,avatar_url,sum(150+h%1051)::bigint,count(*)::bigint,count(*) FILTER(WHERE h%100<52)::bigint FROM events
WHERE event_time<(least(as_of,period_end::timestamp AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul') GROUP BY id,username,avatar_url;
$function$;

CREATE OR REPLACE FUNCTION public.leaderboard_bot_lifetime(p_ids uuid[])
RETURNS TABLE(id uuid, total_score bigint, total_games bigint, wins bigint)
LANGUAGE sql STABLE SET search_path TO 'public' AS $function$
WITH picked AS (
 SELECT b.id,b.seed,b.simulation_start,(('x'||substr(md5('profile:'||b.seed),1,7))::bit(28)::int) ph, public.leaderboard_bot_activity(b.seed) act
 FROM public.leaderboard_bots b WHERE b.id = ANY(p_ids)
), ev AS (
 SELECT p.id,(('x'||substr(md5(p.seed||':'||d::date||':'||slot),1,7))::bit(28)::int) h,
 d::date+(((('x'||substr(md5('time:'||p.seed||':'||d::date||':'||slot),1,7))::bit(28)::int)%86400)*interval '1 second') event_time
 FROM picked p
 CROSS JOIN LATERAL generate_series(p.simulation_start::timestamp,(now() AT TIME ZONE 'Europe/Istanbul')::date::timestamp,interval '1 day') d
 CROSS JOIN generate_series(1,4) slot
 WHERE slot <= (('x'||substr(md5('games:'||p.seed||':'||d::date),1,7))::bit(28)::int)%5
 AND (('x'||substr(md5('day:'||p.seed||':'||d::date),1,7))::bit(28)::int)%100 < p.act
), sim AS (
 SELECT e.id,sum(150+e.h%1051)::bigint s,count(*)::bigint g,count(*) FILTER(WHERE e.h%100<52)::bigint w
 FROM ev e WHERE e.event_time<(now() AT TIME ZONE 'Europe/Istanbul') GROUP BY e.id
)
SELECT p.id,
 coalesce(s.s,0)+(p.ph%420)::bigint*(420+(p.ph/7)%380),
 coalesce(s.g,0)+(p.ph%420),
 coalesce(s.w,0)+((p.ph%420)*(40+(p.ph/420)%20))/100
FROM picked p LEFT JOIN sim s ON s.id=p.id;
$function$;
REVOKE ALL ON FUNCTION public.leaderboard_bot_lifetime(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leaderboard_bot_lifetime(uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_leaderboard_bot_profile(p_bot_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
 b public.leaderboard_bots%ROWTYPE;
 today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
 h int;
 v_score bigint; v_games bigint; v_wins bigint;
 words text[] := ARRAY['KELİMELER','ARKADAŞLIK','GÖKYÜZÜ','YILDIZLAR','KARANLIK','DENİZALTI','MASALCI','KİTAPLIK','BAHÇIVAN','SEVGİLER','ÇİÇEKLER','YOLCULUK','DOSTLUK','KALEMLİK','TERAZİ'];
 v_word text;
BEGIN
 IF auth.uid() IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO b FROM public.leaderboard_bots WHERE id=p_bot_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 h := ('x'||substr(md5('profile:'||b.seed),1,7))::bit(28)::int;
 SELECT l.total_score,l.total_games,l.wins INTO v_score,v_games,v_wins FROM public.leaderboard_bot_lifetime(ARRAY[p_bot_id]) l;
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

UPDATE public.leaderboard_bots b SET avatar_url='/leaderboard-bot-photos/'||r.n||'.webp'
FROM (SELECT id,row_number() OVER(ORDER BY seed) n FROM public.leaderboard_bots WHERE avatar_url LIKE '/leaderboard-bot-photos/%') r
WHERE r.id=b.id;
CREATE UNIQUE INDEX IF NOT EXISTS leaderboard_bots_unique_photo ON public.leaderboard_bots(avatar_url) WHERE avatar_url LIKE '/leaderboard-bot-photos/%';