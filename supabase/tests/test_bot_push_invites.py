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
        cls.sql(next(p.read_text() for p in sorted((ROOT/'supabase/migrations').glob('*.sql'),reverse=True) if 'ADD COLUMN invite_slot' in p.read_text()))
    def setUp(self):
        super().setUp()
        self.sql("TRUNCATE bot_push_invites,bot_push_tickets,notifications,user_presence; INSERT INTO profiles(id,username,last_seen) SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'Test', '2026-12-19 05:00Z' FROM generate_series(1,1000)i;")
    def send_day(self):
        total=0
        for hour in range(6,19):
            # A dispatch processes at most 100 recipients, just like production.
            total+=int(self.sql(f"SELECT count(*) FROM prepare_bot_push_invites('2026-12-19 {hour:02}:00Z');"))
        return total
    def test_daily_limit(self):
        self.assertGreater(self.send_day(),0)
        self.assertEqual(self.send_day(),0)
        self.assertEqual(self.sql("SELECT count(*) FROM (SELECT user_id,count(*) FROM bot_push_invites GROUP BY user_id HAVING count(*)>2)x;"),'0')
        self.assertGreater(int(self.sql("SELECT count(*) FROM bot_push_invites WHERE invite_slot=2;")),0)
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
        self.send_day()
        # Exact deterministic 40% daily selection, not a new roll every hour.
        self.assertEqual(self.sql("SELECT count(*) FROM bot_push_invites WHERE invite_slot=1;"), self.sql("SELECT count(*) FROM profiles WHERE (('x'||substr(md5(id::text||'2026-12-19'||':chance'),1,8))::bit(32)::bigint %100)<40;"))
        self.assertEqual(self.sql("SELECT count(*) FROM notifications WHERE type<>'room_invite' OR related_id NOT LIKE 'bot:%';"),'0')
    def test_second_invite_chance_is_twenty_percent(self):
        self.send_day()
        # Only users with enough daytime remaining and a <20 roll get a second invite.
        self.assertEqual(self.sql("SELECT count(*) FROM bot_push_invites WHERE invite_slot=2;"),self.sql("SELECT count(*) FROM bot_push_invites WHERE invite_slot=1 AND created_at<='2026-12-19 14:00Z' AND (('x'||substr(md5(user_id::text||invite_date::text||':second-chance'),1,8))::bit(32)::bigint %100)<20;"))
    def test_second_invite_waits_four_hours_and_uses_different_bot(self):
        self.send_day()
        self.assertEqual(self.sql("SELECT count(*) FROM bot_push_invites a JOIN bot_push_invites b USING(user_id,invite_date) WHERE a.invite_slot=1 AND b.invite_slot=2 AND (b.created_at<a.created_at+interval '4 hours' OR b.bot_id=a.bot_id);"),'0')
    def test_missed_hour_is_retried(self):
        target=self.sql("SELECT id FROM profiles WHERE (('x'||substr(md5(id::text||'2026-12-19'||':chance'),1,8))::bit(32)::bigint %100)<40 AND (('x'||substr(md5(id::text||'2026-12-19'||':hour'),1,8))::bit(32)::bigint %13)=0 LIMIT 1;")
        self.sql(f"DELETE FROM profiles WHERE id<>'{target}'; UPDATE profiles SET last_seen='2026-12-19 05:50Z';")
        self.assertEqual(self.sql("SELECT count(*) FROM prepare_bot_push_invites('2026-12-19 06:00Z');"),'0')
        self.assertEqual(self.sql("SELECT count(*) FROM prepare_bot_push_invites('2026-12-19 07:00Z');"),'1')
    def test_fresh_presence_excludes_stale_profile(self):
        self.sql("INSERT INTO user_presence SELECT id,true,'2026-12-19 06:00' FROM profiles;")
        self.assertEqual(self.sql("SELECT count(*) FROM prepare_bot_push_invites('2026-12-19 06:00Z');"),'0')
    def test_invalid_slot_is_rejected(self):
        self.send_day()
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql("UPDATE bot_push_invites SET invite_slot=3;")
    def test_concurrent_dispatch_is_idempotent(self):
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            list(executor.map(self.sql,["SELECT count(*) FROM prepare_bot_push_invites('2026-12-19 06:00Z');"]*2))
        self.assertEqual(self.sql("SELECT count(*) FROM bot_push_invites WHERE invite_slot<>1;"),'0')
        self.assertEqual(self.sql("SELECT (SELECT count(*) FROM notifications)=(SELECT count(*) FROM bot_push_invites);"),'t')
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
