CREATE FUNCTION public.get_my_leaderboard_entry(period_type text)
RETURNS TABLE(user_id uuid, username text, avatar_url text, score bigint, games_played bigint, games_won bigint, rank_position bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE period_start date; period_end date; today date := (now() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
 IF auth.uid() IS NULL THEN RETURN; END IF;
 IF period_type NOT IN ('weekly','monthly','season') THEN RAISE EXCEPTION 'Invalid leaderboard period'; END IF;
 period_start := CASE period_type WHEN 'weekly' THEN date_trunc('week',today)::date WHEN 'monthly' THEN date_trunc('month',today)::date ELSE (date_trunc('year',today)+((extract(month FROM today)::int-1)/4)*interval '4 months')::date END;
 period_end := CASE period_type WHEN 'weekly' THEN period_start+7 WHEN 'monthly' THEN (period_start+interval '1 month')::date ELSE (period_start+interval '4 months')::date END;
 RETURN QUERY WITH humans AS (
 SELECT w.user_id,sum(w.total_score)::bigint score,sum(w.games_played)::bigint played,sum(w.games_won)::bigint won FROM public.weekly_stats w WHERE period_type='weekly' AND w.week_start=period_start AND w.total_score>0 GROUP BY w.user_id
 UNION ALL SELECT m.user_id,sum(m.total_score)::bigint,sum(m.games_played)::bigint,sum(m.games_won)::bigint FROM public.monthly_stats m WHERE period_type IN ('monthly','season') AND m.month_start>=period_start AND m.month_start<period_end AND m.total_score>0 GROUP BY m.user_id
 ), combined AS (
 SELECT h.user_id,coalesce(p.username,'Anonim') username,p.avatar_url,h.score,h.played games_played,h.won games_won FROM humans h JOIN public.profiles p ON p.id=h.user_id
 UNION ALL SELECT b.user_id,b.username||' · Bot',b.avatar_url,b.score,b.games_played,b.games_won FROM public.leaderboard_bot_totals(period_start,period_end,least(now(),period_end::timestamp AT TIME ZONE 'Europe/Istanbul')) b
 ), ranked AS (SELECT c.*,row_number() OVER(ORDER BY c.score DESC,c.games_won DESC,c.games_played ASC,c.user_id ASC) pos FROM combined c)
 SELECT r.user_id,r.username,r.avatar_url,r.score,r.games_played,r.games_won,r.pos FROM ranked r WHERE r.user_id=auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.get_my_leaderboard_entry(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_leaderboard_entry(text) TO authenticated;