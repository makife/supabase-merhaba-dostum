-- Günlük oyun sıralamaları: hazır oyuncular da her gün oynar; sonuçlar tarihten üretilir, herkeste aynıdır.
CREATE OR REPLACE FUNCTION public.daily_challenge_unit(p_key text)
RETURNS double precision LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$ SELECT (('x'||substr(md5(p_key),1,7))::bit(28)::int) / 268435456.0::double precision $$;

CREATE OR REPLACE FUNCTION public.daily_challenge_bot_scores(p_type text, p_date date, p_as_of timestamptz DEFAULT now())
RETURNS TABLE(user_id uuid, username text, avatar_url text, score numeric, words_found integer, moves_count integer, time_seconds integer, played_at timestamptz)
LANGUAGE sql STABLE SET search_path TO 'public'
AS $$
WITH range AS (
 SELECT r.lo,r.hi FROM (VALUES ('puzzle',15,20),('reaktor',17,25),('neon_blitz',12,19),('memory',8,11),('kelime_avi',9,15)) r(t,lo,hi) WHERE r.t=p_type
), total AS (
 SELECT lo+floor(public.daily_challenge_unit('count:'||p_type||':'||p_date)*(hi-lo+1))::int n FROM range
), ordered AS (
 -- Sık oynayan oyuncular günlük oyunlarda da daha sık görünür.
 SELECT b.*,row_number() OVER(ORDER BY -ln(greatest(public.daily_challenge_unit('pick:'||p_type||':'||p_date||':'||b.seed),1e-9))/public.leaderboard_bot_activity(b.seed),b.seed) pos
 FROM public.leaderboard_bots b
 WHERE b.simulation_start<=p_date AND (b.created_at AT TIME ZONE 'Europe/Istanbul')::date<=p_date AND p_date>=date '2026-12-30'
), drawn AS (
 SELECT o.id,o.username,o.avatar_url,
 -- Oyuncunun kalıcı becerisi ile o günkü formu birlikte sonucu belirler.
 0.45*public.daily_challenge_unit('skill:'||p_type||':'||o.seed)+0.55*public.daily_challenge_unit('form:'||p_type||':'||p_date||':'||o.seed) q,
 public.daily_challenge_unit('pace:'||p_type||':'||p_date||':'||o.seed) pace,
 public.daily_challenge_unit('fail:'||p_type||':'||p_date||':'||o.seed) fail,
 public.daily_challenge_unit('night:'||p_type||':'||p_date||':'||o.seed) night,
 public.daily_challenge_unit('time:'||p_type||':'||p_date||':'||o.seed) tm
 FROM ordered o CROSS JOIN total WHERE o.pos<=total.n
), base AS (
 SELECT d.*,
 (p_date::timestamp+CASE WHEN d.night<0.12 THEN interval '3 minutes'+d.tm*interval '100 minutes' ELSE interval '450 minutes'+power(d.tm,1.3)*interval '960 minutes' END) AT TIME ZONE 'Europe/Istanbul' at_time,
 CASE p_type
  WHEN 'puzzle' THEN 2*round(17+65*power(1-d.q,1.5))
  WHEN 'reaktor' THEN 10*round(4+190*power(d.q,2.2))
  WHEN 'neon_blitz' THEN 2+round(15*power(d.q,1.2))
  WHEN 'memory' THEN CASE WHEN d.fail<0.15 THEN 0 ELSE 26+round(15*(1-d.q)) END
  WHEN 'kelime_avi' THEN 4*round(5+780*power(d.q,2.3))
 END::int raw
 FROM drawn d
), played AS (
 SELECT b.*,CASE p_type WHEN 'puzzle' THEN round(b.raw*(0.26+0.3*b.pace))::int WHEN 'memory' THEN 52+round(34*b.pace)::int ELSE 0 END secs FROM base b
)
SELECT p.id,p.username,p.avatar_url,
 CASE p_type WHEN 'puzzle' THEN round(p.raw+p.secs/5.0,2) WHEN 'memory' THEN CASE WHEN p.raw=0 THEN 0 ELSE round(10000.0/(p.secs*p.raw),2) END ELSE p.raw::numeric END,
 CASE p_type WHEN 'neon_blitz' THEN p.raw-1
  WHEN 'reaktor' THEN CASE WHEN p.raw<120 THEN 0 ELSE greatest(1,floor(p.raw/(190+40*p.pace)))::int END
  WHEN 'kelime_avi' THEN greatest(3,round(147*power(p.raw/1436.0,0.745)*(0.95+0.1*p.pace)))::int
  ELSE p.raw END,
 CASE WHEN p_type='puzzle' THEN p.raw ELSE 0 END,
 CASE WHEN p_type='puzzle' THEN p.secs ELSE 0 END,
 p.at_time
FROM played p WHERE p.at_time<=p_as_of
$$;

CREATE OR REPLACE FUNCTION public.daily_challenge_leaderboard(p_type text, p_date date)
RETURNS TABLE(id uuid, user_id uuid, username text, avatar_url text, score numeric, words_found integer, moves_count integer, time_seconds integer, date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
SELECT e.id,e.user_id,e.username,e.avatar_url,e.score,e.words_found,e.moves_count,e.time_seconds,p_date FROM (
 SELECT c.id,c.user_id,c.username,c.avatar_url,c.score,c.words_found,coalesce(c.moves_count,0) moves_count,coalesce(c.time_seconds,0) time_seconds,c.created_at FROM public.challenge_scores c WHERE c.challenge_type=p_type AND c.date=p_date
 UNION ALL
 SELECT b.user_id,b.user_id,b.username,b.avatar_url,b.score,b.words_found,b.moves_count,b.time_seconds,b.played_at FROM public.daily_challenge_bot_scores(p_type,p_date) b
) e
WHERE p_type<>'puzzle' OR e.score>0
ORDER BY CASE WHEN p_type='puzzle' THEN e.score ELSE -e.score END,e.created_at,e.user_id LIMIT 50
$$;

-- Birinciliği hazır oyuncu aldıysa satır NULL oyuncuyla döner: ödül kimseye verilmez, ikinciye geçmez.
CREATE OR REPLACE FUNCTION public.daily_challenge_winner(p_type text, p_date date)
RETURNS TABLE(user_id uuid, username text, score numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
SELECT CASE WHEN EXISTS(SELECT 1 FROM public.leaderboard_bots b WHERE b.id=l.user_id) THEN NULL ELSE l.user_id END,l.username,l.score
FROM public.daily_challenge_leaderboard(p_type,p_date) WITH ORDINALITY l(id,user_id,username,avatar_url,score,words_found,moves_count,time_seconds,date,ord)
ORDER BY l.ord LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.daily_challenge_unit(text),public.daily_challenge_bot_scores(text,date,timestamptz),public.daily_challenge_leaderboard(text,date),public.daily_challenge_winner(text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.daily_challenge_leaderboard(text,date) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.daily_challenge_unit(text),public.daily_challenge_bot_scores(text,date,timestamptz),public.daily_challenge_winner(text,date) TO service_role;