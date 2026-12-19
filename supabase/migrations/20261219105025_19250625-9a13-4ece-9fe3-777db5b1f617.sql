REVOKE ALL ON FUNCTION public.leaderboard_bot_totals(date,date,timestamptz) FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.leaderboard_prize_slots(text,date) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leaderboard_bot_totals(date,date,timestamptz),public.leaderboard_prize_slots(text,date) TO service_role;