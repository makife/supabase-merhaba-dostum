"""Run the actual rematch migration in an isolated local PostgreSQL cluster.
No production connection or real player rows are used.
Usage: python3 supabase/tests/test_rematch_concurrency.py
"""
import concurrent.futures
import json
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import threading
import unittest

ROOT = Path(__file__).resolve().parents[2]
A = '00000000-0000-0000-0000-000000000001'
B = '00000000-0000-0000-0000-000000000002'
C = '00000000-0000-0000-0000-000000000003'

class LeaderboardBotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = Path(tempfile.mkdtemp(prefix='leaderboard-pg-'))
        cls.prefix=[]
        if os.geteuid()==0:
            account=pwd.getpwnam('nobody'); os.chown(cls.folder,account.pw_uid,account.pw_gid)
            cls.prefix=['runuser','-u','nobody','--']
        cls.data=cls.folder/'data'
        cls.execute(['initdb','-D',str(cls.data),'-A','trust','-U','leader_test','--no-locale','--encoding=UTF8'])
        cls.execute(['pg_ctl','-D',str(cls.data),'-l',str(cls.folder/'server.log'),'-o',f'-k {cls.folder} -p 55440 -h ""','start'])
        cls.sql("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE TABLE profiles(id uuid PRIMARY KEY,username text,avatar_url text); CREATE TABLE weekly_stats(user_id uuid,week_start date,total_score integer,games_played integer,games_won integer); CREATE TABLE monthly_stats(user_id uuid,month_start date,total_score integer,games_played integer,games_won integer);")
        files=sorted((ROOT/'supabase/migrations').glob('*.sql'))
        source=next(p.read_text() for p in reversed(files) if 'CREATE TABLE public.leaderboard_bots' in p.read_text())
        cls.sql(source)
        cls.sql("REVOKE ALL ON FUNCTION leaderboard_bot_totals(date,date,timestamptz),leaderboard_prize_slots(text,date) FROM anon,authenticated;")
        ticket_source=next(p.read_text() for p in reversed(files) if 'CREATE TABLE public.leaderboard_award_tickets' in p.read_text())
        cls.sql(ticket_source[:ticket_source.index('CREATE FUNCTION public.dispatch_leaderboard_awards')])
        cls.sql("UPDATE leaderboard_bots SET created_at='2026-01-01',simulation_start='2026-01-01';")
        cls.sql("CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;")
        own_source=next(p.read_text() for p in reversed(files) if 'CREATE FUNCTION public.get_my_leaderboard_entry' in p.read_text())
        cls.sql(own_source)
        cls.sql("CREATE TABLE friendships(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,friend_id uuid NOT NULL,status text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,friend_id)); CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text NOT NULL,message text NOT NULL,is_read boolean,related_id text,created_at timestamptz DEFAULT now());")
        cls.sql(next(p.read_text() for p in reversed(files) if 'CREATE FUNCTION public.resolve_bot_friend_requests' in p.read_text()))
        cls.sql(next(p.read_text() for p in reversed(files) if 'FUNCTION public.leaderboard_bot_lifetime' in p.read_text()))

    @classmethod
    def tearDownClass(cls):
        cls.execute(['pg_ctl','-D',str(cls.data),'stop','-m','fast']);shutil.rmtree(cls.folder)
    @classmethod
    def execute(cls,command,**kwargs):
        command[0]=str(Path(shutil.which(command[0])).resolve())
        return subprocess.run(cls.prefix+command,check=True,text=True,capture_output=True,**kwargs)
    @classmethod
    def sql(cls,query):
        return cls.execute(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h',str(cls.folder),'-p','55440','-U','leader_test','-d','postgres'],input=query).stdout.strip()
    def setUp(self):
        self.sql('TRUNCATE profiles,weekly_stats,monthly_stats;')
    def test_fixed_225_unique_bots(self):
        self.assertEqual(self.sql("SELECT count(*)||','||count(DISTINCT username)||','||count(DISTINCT avatar_url) FROM leaderboard_bots;"),'225,225,144')
    def test_no_photo_is_shared_by_two_bots(self):
        self.assertEqual(self.sql("SELECT count(*)||','||count(DISTINCT avatar_url) FROM leaderboard_bots WHERE avatar_url LIKE '/leaderboard-bot-photos/%';"),'90,90')
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql("UPDATE leaderboard_bots SET avatar_url='/leaderboard-bot-photos/1.webp' WHERE avatar_url='/leaderboard-bot-photos/2.webp';")
    def test_bots_leave_room_for_real_players_in_top_100(self):
        # Most bots play only now and then, so a real player with a modest score is still listed.
        for period,start in [('weekly','2026-12-14'),('monthly','2026-12-01'),('season','2026-09-01')]:
            self.sql("TRUNCATE profiles,weekly_stats,monthly_stats; INSERT INTO profiles VALUES('00000000-0000-0000-0000-000000000001','Human',NULL);")
            top=int(self.sql(f"SELECT max(score) FROM competitive_leaderboard('{period}','{start}','2026-12-19T10:00:00Z',1000);"))
            table='weekly_stats' if period=='weekly' else 'monthly_stats'
            self.sql(f"INSERT INTO {table} VALUES('00000000-0000-0000-0000-000000000001','{start}',{top//3},10,5);")
            rank=int(self.sql(f"SELECT rank_position FROM competitive_leaderboard('{period}','{start}','2026-12-19T10:00:00Z',1000) WHERE NOT is_bot;"))
            self.assertLessEqual(rank,100,period)
    def test_every_bot_has_a_level_score_matching_its_profile(self):
        self.assertEqual(self.sql("SELECT count(*)||','||count(*) FILTER(WHERE total_score>0 AND wins<=total_games) FROM leaderboard_bot_lifetime((SELECT array_agg(id) FROM leaderboard_bots));"),'225,225')
        self.assertEqual(self.as_user(A,"SELECT bool_and((get_leaderboard_bot_profile(l.id)->>'total_score')::bigint=l.total_score) FROM leaderboard_bot_lifetime((SELECT array_agg(id) FROM (SELECT id FROM leaderboard_bots ORDER BY seed LIMIT 5) x)) l;"),'t')
        self.assertEqual(self.sql("SELECT has_function_privilege('anon','leaderboard_bot_lifetime(uuid[])','EXECUTE')::text||has_function_privilege('authenticated','leaderboard_bot_lifetime(uuid[])','EXECUTE')::text;"),'falsetrue')
    def seed_ranked_humans(self):
        self.sql("INSERT INTO profiles SELECT ('00000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,'Player '||i,NULL FROM generate_series(1,1200) i; INSERT INTO weekly_stats SELECT id,date_trunc('week',now() AT TIME ZONE 'Europe/Istanbul')::date,10000000-(row_number() OVER(ORDER BY id))::int,20,10 FROM profiles; INSERT INTO monthly_stats SELECT user_id,date_trunc('month',now() AT TIME ZONE 'Europe/Istanbul')::date,total_score,games_played,games_won FROM weekly_stats;")
    def test_personal_rank_110_in_all_periods(self):
        self.seed_ranked_humans()
        for period in ['weekly','monthly','season']:
            self.assertEqual(self.sql(f"SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000110'; SELECT rank_position FROM get_my_leaderboard_entry('{period}');"),'110')
    def test_personal_rank_beyond_1000(self):
        self.seed_ranked_humans()
        self.assertEqual(self.sql("SET request.jwt.claim.sub='00000000-0000-0000-0000-000000001100'; SELECT rank_position FROM get_my_leaderboard_entry('weekly');"),'1100')
    def test_personal_rank_authorization(self):
        self.seed_ranked_humans()
        self.assertEqual(self.sql("SELECT count(*) FROM get_my_leaderboard_entry('weekly');"),'0')
        self.assertEqual(self.sql("SELECT has_function_privilege('anon','get_my_leaderboard_entry(text)','EXECUTE');"),'f')
        self.assertEqual(self.sql("SET ROLE authenticated; SET request.jwt.claim.sub='00000000-0000-0000-0000-000000000110'; SELECT user_id::text||':'||rank_position FROM get_my_leaderboard_entry('weekly');"),'00000000-0000-0000-0000-000000000110:110')
    def test_monotonic_and_identical_device_results(self):
        self.assertEqual(self.sql("WITH a AS(SELECT * FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2026-12-18T10:00:00Z')),b AS(SELECT * FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2026-12-19T10:00:00Z')) SELECT count(*) FROM a JOIN b USING(user_id) WHERE b.score<a.score OR b.games_played<a.games_played OR b.games_won<b.games_won OR b.games_won>b.games_played;"),'0')
        self.assertEqual(self.sql("SELECT sum(score) FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2026-12-19T10:00:00Z');"),self.sql("SELECT sum(score) FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2026-12-19T10:00:00Z');"))
        self.assertEqual(self.sql("WITH a AS(SELECT sum(score) s FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2026-12-18T10:00:00Z')),b AS(SELECT sum(score) s FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2026-12-19T10:00:00Z')) SELECT b.s>a.s FROM a,b;"),'t')
    def test_closed_period_stops_growing(self):
        self.assertEqual(self.sql("SELECT sum(score) FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2026-12-21T00:00:00Z');"),self.sql("SELECT sum(score) FROM leaderboard_bot_totals('2026-12-14','2026-12-21','2027-01-10T00:00:00Z');"))
    def test_historical_period_has_no_new_bots(self):
        self.assertEqual(self.sql("SELECT count(*) FROM leaderboard_bot_totals('2025-12-01','2026-01-01','2025-12-31T21:00:00Z');"),'0')
    def test_season_has_exclusive_upper_bound(self):
        self.sql("INSERT INTO profiles VALUES('00000000-0000-0000-0000-000000000001','Human',NULL); INSERT INTO monthly_stats VALUES('00000000-0000-0000-0000-000000000001','2026-09-01',500000,100,50),('00000000-0000-0000-0000-000000000001','2027-01-01',900000,100,50);")
        self.assertEqual(self.sql("SELECT score FROM competitive_leaderboard('season','2026-09-01','2027-02-01',300) WHERE NOT is_bot;"),'500000')
    def test_bot_prize_slot_is_null_and_human_keeps_second(self):
        self.sql("INSERT INTO profiles VALUES('00000000-0000-0000-0000-000000000001','Human',NULL); INSERT INTO weekly_stats SELECT '00000000-0000-0000-0000-000000000001','2026-12-14',(max(score)+min(score))/2,999,0 FROM competitive_leaderboard('weekly','2026-12-14','2026-12-20T21:00:00Z',2);")
        self.assertEqual(self.sql("SELECT coalesce(user_id::text,'BOT')||':'||rank_position FROM leaderboard_prize_slots('weekly','2026-12-14');").splitlines(),['BOT:1','00000000-0000-0000-0000-000000000001:2','BOT:3'])
    def test_privileges_and_public_labels(self):
        self.assertEqual(self.sql("SELECT has_table_privilege('authenticated','leaderboard_bots','UPDATE');"),'f')
        self.assertEqual(self.sql("SELECT has_function_privilege('anon','leaderboard_prize_slots(text,date)','EXECUTE');"),'f')
        self.assertEqual(self.sql("SELECT count(*) FROM competitive_leaderboard('weekly','2026-12-14','2026-12-19',300) WHERE is_bot AND username ILIKE '%bot%';"),'0')
        self.assertEqual(self.sql("SELECT has_function_privilege('anon','resolve_bot_friend_requests()','EXECUTE')::text||has_function_privilege('anon','get_leaderboard_bot_profile(uuid)','EXECUTE')::text;"),'falsefalse')

    def as_user(self,user,query):
        return self.sql(f"SET request.jwt.claim.sub='{user}'; {query}")
    def test_bot_profile_matches_leaderboard_progress(self):
        bot=self.sql("SELECT id FROM leaderboard_bots ORDER BY seed LIMIT 1;")
        self.assertEqual(self.sql(f"SELECT get_leaderboard_bot_profile('{bot}') IS NULL;"),'t')
        row=self.as_user(A,f"SELECT (p->>'total_score')::bigint>=t.score, (p->>'total_games')::bigint>=t.games_played, (p->>'wins')::bigint+(p->>'losses')::bigint=(p->>'total_games')::bigint, p->>'username'=b.username FROM leaderboard_bots b, get_leaderboard_bot_profile(b.id) p, leaderboard_bot_totals(b.simulation_start,((now() AT TIME ZONE 'Europe/Istanbul')::date+1),now()) t WHERE b.id='{bot}' AND t.user_id=b.id;")
        self.assertEqual(row,'t|t|t|t')
        base=self.as_user(A,f"SELECT ((p->>'total_games')::bigint-t.games_played) BETWEEN 0 AND 419 FROM get_leaderboard_bot_profile('{bot}') p, leaderboard_bot_totals('2026-01-01',((now() AT TIME ZONE 'Europe/Istanbul')::date+1),now()) t WHERE t.user_id='{bot}';")
        self.assertEqual(base,'t')
    def test_bot_friend_requests_are_answered_only_for_the_sender_after_a_wait(self):
        self.sql("TRUNCATE friendships,notifications;")
        self.sql(f"INSERT INTO friendships(user_id,friend_id,status,created_at) SELECT '{A}',id,'pending',now()-interval '10 minutes' FROM leaderboard_bots ORDER BY seed LIMIT 60; INSERT INTO friendships(user_id,friend_id,status,created_at) SELECT '{B}',id,'pending',now()-interval '10 minutes' FROM leaderboard_bots ORDER BY seed LIMIT 1; INSERT INTO friendships(user_id,friend_id,status,created_at) VALUES('{A}','{C}','pending',now()-interval '10 minutes'); INSERT INTO friendships(user_id,friend_id,status) SELECT '{A}',id,'pending' FROM leaderboard_bots ORDER BY seed DESC LIMIT 1;")
        self.assertEqual(self.as_user(A,"SELECT resolve_bot_friend_requests()::text;"),'{"pending": 1, "resolved": 60}')
        accepted=int(self.sql(f"SELECT count(*) FROM friendships WHERE user_id='{A}' AND status='accepted';"))
        self.assertTrue(25<=accepted<=55,accepted)
        self.assertEqual(self.sql(f"SELECT count(*) FROM notifications WHERE user_id='{A}' AND type='friend_request_accepted';"),str(accepted))
        self.assertEqual(self.sql(f"SELECT count(*) FROM friendships WHERE user_id='{A}' AND status='pending';"),'2')
        self.assertEqual(self.sql(f"SELECT status FROM friendships WHERE user_id='{B}';"),'pending')
        self.assertEqual(self.sql(f"SELECT status FROM friendships WHERE user_id='{A}' AND friend_id='{C}';"),'pending')
        self.assertEqual(self.as_user(A,"SELECT resolve_bot_friend_requests()::text;"),'{"pending": 1, "resolved": 0}')

    def test_scheduler_ticket_is_single_use_fresh_and_private(self):
        self.sql("INSERT INTO leaderboard_award_tickets(ticket_hash) VALUES(md5('one-use')); INSERT INTO leaderboard_award_tickets(ticket_hash,created_at) VALUES(md5('old'),now()-interval '6 minutes');")
        self.assertEqual(self.sql("SELECT consume_leaderboard_award_ticket('unknown');"),'f')
        self.assertEqual(self.sql("SELECT consume_leaderboard_award_ticket('old');"),'f')
        self.assertEqual(self.sql("SELECT consume_leaderboard_award_ticket('one-use');"),'t')
        self.assertEqual(self.sql("SELECT consume_leaderboard_award_ticket('one-use');"),'f')
        self.assertEqual(self.sql("SELECT has_function_privilege('anon','consume_leaderboard_award_ticket(text)','EXECUTE');"),'f')

    def test_equal_scores_rank_by_wins_then_fewer_games_for_awards(self):
        self.sql("INSERT INTO profiles VALUES('00000000-0000-0000-0000-000000000001','A',NULL),('00000000-0000-0000-0000-000000000002','B',NULL),('00000000-0000-0000-0000-000000000003','C',NULL); INSERT INTO weekly_stats VALUES('00000000-0000-0000-0000-000000000001','2026-12-14',1000000,20,5),('00000000-0000-0000-0000-000000000002','2026-12-14',1000000,15,6),('00000000-0000-0000-0000-000000000003','2026-12-14',1000000,10,6);")
        self.assertEqual(self.sql("SELECT username FROM competitive_leaderboard('weekly','2026-12-14','2026-12-20T21:00:00Z',3);").splitlines(),['C','B','A'])
        self.assertEqual(self.sql("SELECT right(user_id::text,1) FROM leaderboard_prize_slots('weekly','2026-12-14');").splitlines(),['3','2','1'])

if __name__=='__main__': unittest.main(verbosity=2)
