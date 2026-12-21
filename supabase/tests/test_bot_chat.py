"""Bot chat scheduling rules in isolated PostgreSQL; never calls the AI or posts a real message."""
from test_leaderboard_bots import LeaderboardBotTests, ROOT
import os
import subprocess
import unittest
os.environ["PGPORT"]="55440"
os.environ["PGSSLMODE"]="disable"

NOON="2026-12-21 09:00Z"  # 12:00 Türkiye saati
USER="00000000-0000-4000-8000-000000000001"

class BotChatTests(LeaderboardBotTests):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.sql("CREATE TABLE global_chat(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,username text NOT NULL,message text NOT NULL,avatar_url text,created_at timestamptz DEFAULT now()); CREATE TABLE user_presence(user_id uuid,is_online boolean); GRANT ALL ON global_chat TO authenticated,service_role;")
        cls.sql(next(p.read_text() for p in sorted((ROOT/'supabase/migrations').glob('*.sql'),reverse=True) if 'CREATE TABLE public.bot_chat_sessions' in p.read_text()))
        latest=next(p.read_text() for p in sorted((ROOT/'supabase/migrations').glob('*.sql'),reverse=True) if 'FUNCTION public.bot_chat_on_player_message' in p.read_text())
        cls.sql(latest[:latest.index('SELECT cron.schedule')])
        cls.sql(next(p.read_text() for p in sorted((ROOT/'supabase/migrations').glob('*.sql'),reverse=True) if 'v_chance := 1;' in p.read_text()))
        cls.bot=cls.sql("SELECT id FROM leaderboard_bots ORDER BY id LIMIT 1;")
    def setUp(self):
        super().setUp()
        self.sql("TRUNCATE global_chat,bot_chat_sessions,user_presence;")
    def plan(self,roll,now=NOON):
        return self.sql(f"SELECT coalesce(plan_bot_chat('{now}',{roll}),'none');")
    def say(self,minutes_ago,user='NULL',bot='NULL'):
        self.sql(f"SET ROLE service_role; INSERT INTO global_chat(user_id,bot_id,username,message,created_at) VALUES({user},{bot},'x','selam',timestamptz '{NOON}'-interval '{minutes_ago} minutes');")
    def test_silent_chat_starts_talk_more_often_when_someone_is_online(self):
        self.assertEqual(self.plan(0.07),'none')
        self.assertEqual(self.plan(0.06),'idle')
        self.sql(f"INSERT INTO user_presence VALUES('{USER}',true);")
        self.assertEqual(self.plan(0.34),'idle')
        self.assertEqual(self.plan(0.35),'none')
    def test_no_talk_at_night(self):
        self.assertEqual(self.plan(0,'2026-12-21 00:30Z'),'none')  # 03:30
        self.assertEqual(self.plan(0,'2026-12-21 05:00Z'),'idle')  # 08:00
    def test_real_player_message_gets_a_reply(self):
        self.say(2,user=f"'{USER}'")
        self.assertEqual(self.plan(0.84),'reply')
        self.assertEqual(self.plan(0.85),'none')
    def test_player_inside_an_ongoing_talk_always_gets_a_reply(self):
        self.say(3,bot=f"'{self.bot}'")
        self.say(1,user=f"'{USER}'")
        self.assertEqual(self.plan(0.99),'reply')
    def test_back_and_forth_with_a_player_is_not_held_for_minutes(self):
        self.say(1,user=f"'{USER}'")
        self.sql(f"INSERT INTO bot_chat_sessions(mode,started_at) VALUES('reply',timestamptz '{NOON}'-interval '30 seconds');")
        self.assertEqual(self.plan(0),'reply')
        self.sql(f"INSERT INTO bot_chat_sessions(mode,started_at) VALUES('reply',timestamptz '{NOON}'-interval '10 seconds');")
        self.assertEqual(self.plan(0),'none')
    def test_reply_cap_is_separate_from_quiet_talk_cap(self):
        self.say(1,user=f"'{USER}'")
        self.sql(f"INSERT INTO bot_chat_sessions(mode,started_at) SELECT 'idle',timestamptz '{NOON}'-interval '4 minutes'-i*interval '1 second' FROM generate_series(1,60)i;")
        self.assertEqual(self.plan(0),'reply')
        self.sql(f"INSERT INTO bot_chat_sessions(mode,started_at) SELECT 'reply',timestamptz '{NOON}'-interval '4 minutes'-i*interval '1 second' FROM generate_series(1,300)i;")
        self.assertEqual(self.plan(0),'none')
    def test_recent_bot_talk_is_not_interrupted(self):
        self.say(4,bot=f"'{self.bot}'")
        self.assertEqual(self.plan(0),'none')
        self.sql("TRUNCATE global_chat;")
        self.say(11,bot=f"'{self.bot}'")
        self.assertEqual(self.plan(0),'idle')
    def test_official_helper_messages_do_not_break_silence(self):
        self.say(1)
        self.assertEqual(self.plan(0),'idle')
    def test_three_minute_gap_and_daily_cap(self):
        self.sql(f"INSERT INTO bot_chat_sessions(mode,started_at) VALUES('idle',timestamptz '{NOON}'-interval '2 minutes');")
        self.assertEqual(self.plan(0),'none')
        self.sql(f"TRUNCATE bot_chat_sessions; INSERT INTO bot_chat_sessions(mode,started_at) SELECT 'idle',timestamptz '{NOON}'-interval '4 minutes'-i*interval '1 second' FROM generate_series(1,60)i;")
        self.assertEqual(self.plan(0),'none')
        self.sql("DELETE FROM bot_chat_sessions WHERE id=(SELECT id FROM bot_chat_sessions LIMIT 1);")
        self.assertEqual(self.plan(0),'idle')
    def test_players_cannot_write_as_a_bot_or_plan_talks(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql(f"SET ROLE authenticated; INSERT INTO global_chat(bot_id,username,message) VALUES('{self.bot}','x','y');")
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql(f"SET ROLE authenticated; SELECT plan_bot_chat(now(),0);")
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql("SET ROLE authenticated; SELECT * FROM bot_chat_sessions;")
        self.say(1,bot=f"'{self.bot}'")
    def test_failed_dispatch_never_blocks_a_player_message(self):
        # The isolated database has no HTTP extension, so the dispatch fails whenever its roll succeeds.
        for _ in range(12):
            self.sql(f"SET ROLE authenticated; INSERT INTO global_chat(user_id,username,message) VALUES('{USER}','x','selam');")
        self.assertEqual(self.sql("SELECT count(*) FROM global_chat;"),'12')
        self.assertEqual(self.sql("SELECT count(*) FROM bot_chat_sessions;"),'0')

if __name__=='__main__':
    unittest.main(defaultTest='BotChatTests')
