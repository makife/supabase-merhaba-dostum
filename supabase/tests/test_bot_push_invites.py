"""Daily bot push rules in isolated PostgreSQL; never sends a real push."""
from test_leaderboard_bots import LeaderboardBotTests, ROOT
import unittest
import subprocess
import os
os.environ["PGPORT"]="55440"
os.environ["PGSSLMODE"]="disable"

class BotPushTests(LeaderboardBotTests):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.sql("ALTER TABLE profiles ADD accepts_game_invites boolean DEFAULT true, ADD push_token text DEFAULT 'test-device', ADD banned_until timestamptz, ADD last_seen timestamptz; CREATE TABLE user_presence(user_id uuid,is_online boolean,last_seen timestamp); CREATE SCHEMA IF NOT EXISTS extensions; CREATE FUNCTION extensions.digest(text,text) RETURNS bytea LANGUAGE sql AS $$ SELECT decode(md5($1),'hex') $$;")
        source=next(p.read_text() for p in sorted((ROOT/'supabase/migrations').glob('*.sql'),reverse=True) if 'CREATE TABLE public.bot_push_invites' in p.read_text())
        cls.sql(source[:source.index('CREATE FUNCTION public.dispatch_bot_push_invites')])
    def setUp(self):
        super().setUp()
        self.sql("TRUNCATE bot_push_invites,bot_push_tickets,notifications,user_presence; INSERT INTO profiles(id,username,last_seen) SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'Test', '2026-12-19 05:00Z' FROM generate_series(1,1000)i;")
    def send_day(self):
        return int(self.sql("SELECT count(*) FROM generate_series(6,18)h CROSS JOIN LATERAL prepare_bot_push_invites(('2026-12-19 '||lpad(h::text,2,'0')||':00Z')::timestamptz);"))
    def test_daily_limit(self):
        self.assertGreater(self.send_day(),0)
        self.assertEqual(self.send_day(),0)
        self.assertEqual(self.sql("SELECT count(*) FROM (SELECT user_id,count(*) FROM bot_push_invites GROUP BY user_id HAVING count(*)>1)x;"),'0')
    def test_no_night_push(self):
        self.assertEqual(self.sql("SELECT count(*) FROM prepare_bot_push_invites('2026-12-19 22:00Z');"),'0')
        self.assertEqual(self.sql("SELECT count(*) FROM prepare_bot_push_invites('2026-12-19 05:00Z');"),'0')
    def test_invites_disabled(self):
        self.sql("UPDATE profiles SET accepts_game_invites=false;")
        self.assertEqual(self.send_day(),0)
    def test_online_users_excluded(self):
        self.sql("UPDATE profiles SET last_seen='2026-12-19 20:00Z';")
        self.assertEqual(self.send_day(),0)
    def test_missing_push_token_excluded(self):
        self.sql("UPDATE profiles SET push_token=null;")
        self.assertEqual(self.send_day(),0)
    def test_rare_daily_selection(self):
        sent=self.send_day()
        self.assertGreater(sent,50)
        self.assertLess(sent,250)
        self.assertEqual(self.sql("SELECT count(*) FROM notifications WHERE type<>'room_invite' OR related_id NOT LIKE 'bot:%';"),'0')
    def test_ticket_is_single_use_and_private(self):
        self.sql("INSERT INTO bot_push_tickets VALUES(encode(extensions.digest('ticket','sha256'),'hex'),now());")
        self.assertEqual(self.sql("SELECT consume_bot_push_ticket('ticket');"),'t')
        self.assertEqual(self.sql("SELECT consume_bot_push_ticket('ticket');"),'f')
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql("SET ROLE authenticated; SELECT * FROM prepare_bot_push_invites();")

# Run only these tests; the parent's leaderboard tests are covered by their own suite.
if __name__=='__main__':
    names=[n for n in BotPushTests.__dict__ if n.startswith('test_')]
    result=unittest.TextTestRunner(verbosity=2).run(unittest.TestSuite(BotPushTests(n) for n in names))
    raise SystemExit(not result.wasSuccessful())
