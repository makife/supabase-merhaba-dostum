CREATE TABLE public.leaderboard_bots (
 id uuid PRIMARY KEY, username text NOT NULL UNIQUE, avatar_url text NOT NULL, seed integer NOT NULL UNIQUE,
 simulation_start date NOT NULL DEFAULT ((now() AT TIME ZONE 'Europe/Istanbul')::date - 120),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.leaderboard_bots TO anon, authenticated;
GRANT ALL ON public.leaderboard_bots TO service_role;
ALTER TABLE public.leaderboard_bots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read labelled leaderboard bots" ON public.leaderboard_bots FOR SELECT TO anon, authenticated USING (true);
CREATE FUNCTION public.touch_leaderboard_bot() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
CREATE TRIGGER touch_leaderboard_bot BEFORE UPDATE ON public.leaderboard_bots FOR EACH ROW EXECUTE FUNCTION public.touch_leaderboard_bot();
INSERT INTO public.leaderboard_bots(id,username,avatar_url,seed)
SELECT ('b07b07b0-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid, name,
 CASE WHEN n%5<3 THEN '/avatarlar/'||((n*17)%90+1)||'.svg' ELSE '/leaderboard-bot-photos/'||((n*7)%16+1)||'.webp' END,n
FROM unnest(ARRAY['Deniz.yılmaz','deniz.şahin0','gecekuşu20','Ece_11','ece.kurt1','papatyam21','Mert92','mert.yıldız2','maviyol22','Selin.kaya','selin.polat3','sessizbiri23','Burak_14','burak.aydın4','kitapkurdu24','Zeynep95','zeynep.keskin5','kahvemolası25','Emre.demir','emre.koç6','kelimegezgini26','Elif_17','elif.yılmaz7','sonbahar27','Can98','can.aksoy8','yıldıztozu28','Duru.şahin','duru.demir9','sahilrüzgarı29','Okan_20','okan.tekin0','minikkedi30','Ceren101','ceren.çelik1','yağmursonrası31','Arda.çelik','arda.özcan2','çaykolik32','İrem_23','i̇rem.yalçın3','mavidüş33','Berk104','berk.eren4','akşamüstü34','Ayşe.yıldız','ayşe.arslan5','sarıpapatya35','Eren_26','eren.taş6','incefikrim36','Aslı107','aslı.çetin7','denizkokusu37','Kerem.yalçın','kerem.kaya8','günışığı38','Buse_29','buse.güneş9','kalemizleri39','Tolga110','tolga.şahin0','turuncukedi40','Melis.aydın','melis.kurt1','yeşilçay41','Uğur_32','uğur.yıldız2','ufukyolu42','Sude113','sude.polat3','karamel43','Kaan.arslan','kaan.aydın4','uykusuzbiri44','Esra_35','esra.keskin5','birkelime45','Onur116','onur.koç6','dahaİyisi46','İdil.koç','i̇dil.yılmaz7','rastgeleben47','Yiğit_38','yiğit.aksoy8','uçurtma48','Pınar119','pınar.demir9','sakinsahil49','Umut.çetin','umut.tekin0','gecekuşu50','Eylül_41','eylül.çelik1','papatyam51','Hakan122','hakan.özcan2','maviyol52','Gözde.aksoy','gözde.yalçın3','sessizbiri53','Doruk_44','doruk.eren4','kitapkurdu54','Damla125','damla.arslan5','kahvemolası55','Serhat.güneş','serhat.taş6','kelimegezgini56','Nazlı_47','nazlı.çetin7','sonbahar57','Furkan128','furkan.kaya8','yıldıztozu58','Seda.tekin','seda.güneş9','sahilrüzgarı59','Barış_50','barış.şahin0','minikkedi60','Ezgi131','ezgi.kurt1','yağmursonrası61','Alper.kurt','alper.yıldız2','çaykolik62','Yasemin_53','yasemin.polat3','mavidüş63','Bora134','bora.aydın4','akşamüstü64','Gizem.özcan','gizem.keskin5','sarıpapatya65','Oğuz_56','oğuz.koç6','incefikrim66','Pelin137','pelin.yılmaz7','denizkokusu67','Sinan.polat','sinan.aksoy8','günışığı68','Dilara_59','dilara.demir9','kalemizleri69','Ömer140','ömer.tekin0','turuncukedi70','Nisa.eren','nisa.çelik1','yeşilçay71','Levent_62','levent.özcan2','ufukyolu72','Cansu143','cansu.yalçın3','karamel73','Mete.keskin','mete.eren4','uykusuzbiri74','Tuğçe_65','tuğçe.arslan5','birkelime75','Koray146','koray.taş6','dahaİyisi76','Beyza.taş','beyza.çetin7','rastgeleben77','Murat_68','murat.kaya8','uçurtma78','Sıla149','sıla.güneş9','sakinsahil79','Utku.yılmaz','utku.şahin0','gecekuşu80','Simge_71','simge.kurt1','papatyam81','Engin152','engin.yıldız2','maviyol82','Aylin.kaya','aylin.polat3','sessizbiri83','Erdem_74','erdem.aydın4','kitapkurdu84','Beste155','beste.keskin5','kahvemolası85','Taylan.demir','taylan.koç6','kelimegezgini86','İpek_77','i̇pek.yılmaz7','sonbahar87','Batuhan158','batuhan.aksoy8','yıldıztozu88','Nehir.şahin','nehir.demir9','sahilrüzgarı89','Volkan_80','volkan.tekin0','minikkedi90','Defne161','defne.çelik1','yağmursonrası91','Cem.çelik','cem.özcan2','çaykolik92','Derya_83','derya.yalçın3','mavidüş93','Orçun164','orçun.eren4','akşamüstü94']) WITH ORDINALITY AS s(name,n);
CREATE FUNCTION public.leaderboard_bot_totals(period_start date,period_end date,as_of timestamptz DEFAULT now())
RETURNS TABLE(user_id uuid,username text,avatar_url text,score bigint,games_played bigint,games_won bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH events AS (
 SELECT b.id,b.username,b.avatar_url,(('x'||substr(md5(b.seed||':'||d::date||':'||slot),1,7))::bit(28)::int) h,
 d::date+(((('x'||substr(md5('time:'||b.seed||':'||d::date||':'||slot),1,7))::bit(28)::int)%86400)*interval '1 second') event_time
 FROM public.leaderboard_bots b
 CROSS JOIN LATERAL generate_series(greatest(period_start,b.simulation_start)::timestamp,least(period_end-1,(as_of AT TIME ZONE 'Europe/Istanbul')::date)::timestamp,interval '1 day') d
 CROSS JOIN generate_series(1,4) slot
 WHERE b.created_at<=as_of AND slot <= (('x'||substr(md5('games:'||b.seed||':'||d::date),1,7))::bit(28)::int)%5
)
SELECT id,username,avatar_url,sum(150+h%1051)::bigint,count(*)::bigint,count(*) FILTER(WHERE h%100<52)::bigint FROM events
WHERE event_time<(least(as_of,period_end::timestamp AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul') GROUP BY id,username,avatar_url;
$$;
REVOKE ALL ON FUNCTION public.leaderboard_bot_totals(date,date,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leaderboard_bot_totals(date,date,timestamptz) TO service_role;
CREATE FUNCTION public.competitive_leaderboard(period_type text,period_start date,as_of timestamptz DEFAULT now(),limit_count integer DEFAULT 300)
RETURNS TABLE(user_id uuid,username text,avatar_url text,score bigint,games_played bigint,games_won bigint,rank_position bigint,is_bot boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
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
 UNION ALL SELECT b.user_id,b.username||' · Bot',b.avatar_url,b.score,b.games_played,b.games_won,true FROM public.leaderboard_bot_totals(period_start,period_end,least(as_of,period_end::timestamp AT TIME ZONE 'Europe/Istanbul')) b
 ), ranked AS (SELECT c.*,row_number() OVER(ORDER BY c.score DESC,c.games_won DESC,c.games_played ASC,c.user_id ASC) pos FROM combined c)
 SELECT r.user_id,r.username,r.avatar_url,r.score,r.games_played,r.games_won,r.pos,r.is_bot FROM ranked r ORDER BY r.pos LIMIT greatest(0,least(limit_count,1000));
END $$;
REVOKE ALL ON FUNCTION public.competitive_leaderboard(text,date,timestamptz,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.competitive_leaderboard(text,date,timestamptz,integer) TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard(limit_count integer DEFAULT 100)
RETURNS TABLE(user_id uuid,username text,avatar_url text,weekly_score integer,games_played integer,games_won integer,rank_position integer,rank_change integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH dates AS (SELECT date_trunc('week',now() AT TIME ZONE 'Europe/Istanbul')::date start),
 current_ranks AS(SELECT r.* FROM dates d CROSS JOIN LATERAL public.competitive_leaderboard('weekly',d.start,now(),limit_count) r),
 previous_ranks AS(SELECT r.* FROM dates d CROSS JOIN LATERAL public.competitive_leaderboard('weekly',d.start-7,d.start::timestamp AT TIME ZONE 'Europe/Istanbul',1000) r)
 SELECT c.user_id,c.username,c.avatar_url,c.score::int,c.games_played::int,c.games_won::int,c.rank_position::int,coalesce(p.rank_position-c.rank_position,0)::int FROM current_ranks c LEFT JOIN previous_ranks p USING(user_id) ORDER BY c.rank_position;
$$;
CREATE OR REPLACE FUNCTION public.get_monthly_leaderboard(limit_count integer DEFAULT 100)
RETURNS TABLE(user_id uuid,username text,avatar_url text,monthly_score integer,games_played integer,games_won integer,rank_position integer,rank_change integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH dates AS (SELECT date_trunc('month',now() AT TIME ZONE 'Europe/Istanbul')::date start),
 current_ranks AS(SELECT r.* FROM dates d CROSS JOIN LATERAL public.competitive_leaderboard('monthly',d.start,now(),limit_count) r),
 previous_ranks AS(SELECT r.* FROM dates d CROSS JOIN LATERAL public.competitive_leaderboard('monthly',(d.start-interval '1 month')::date,d.start::timestamp AT TIME ZONE 'Europe/Istanbul',1000) r)
 SELECT c.user_id,c.username,c.avatar_url,c.score::int,c.games_played::int,c.games_won::int,c.rank_position::int,coalesce(p.rank_position-c.rank_position,0)::int FROM current_ranks c LEFT JOIN previous_ranks p USING(user_id) ORDER BY c.rank_position;
$$;
CREATE OR REPLACE FUNCTION public.get_season_leaderboard(limit_count integer DEFAULT 100,season_start_date text DEFAULT NULL)
RETURNS TABLE(user_id uuid,username text,avatar_url text,season_score bigint,games_played bigint,games_won bigint,rank_position bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH dates AS (SELECT coalesce(season_start_date::date,(date_trunc('year',now() AT TIME ZONE 'Europe/Istanbul')+((extract(month FROM now() AT TIME ZONE 'Europe/Istanbul')::int-1)/4)*interval '4 months')::date) start)
 SELECT r.user_id,r.username,r.avatar_url,r.score,r.games_played,r.games_won,r.rank_position FROM dates d CROSS JOIN LATERAL public.competitive_leaderboard('season',d.start,now(),limit_count) r;
$$;
CREATE FUNCTION public.leaderboard_prize_slots(period_type text,period_start date)
RETURNS TABLE(user_id uuid,rank_position bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN r.is_bot THEN NULL::uuid ELSE r.user_id END,r.rank_position FROM public.competitive_leaderboard(period_type,period_start,
 (CASE period_type WHEN 'weekly' THEN period_start+7 WHEN 'monthly' THEN (period_start+interval '1 month')::date ELSE (period_start+interval '4 months')::date END)::timestamp AT TIME ZONE 'Europe/Istanbul',3) r ORDER BY r.rank_position;
$$;
REVOKE ALL ON FUNCTION public.leaderboard_prize_slots(text,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leaderboard_prize_slots(text,date) TO service_role;