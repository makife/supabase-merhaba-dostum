"""Actual chat-action SQL on isolated PostgreSQL, never production or AI."""
from test_leaderboard_bots import LeaderboardBotTests, ROOT, A, B
import concurrent.futures
import subprocess
import unittest

class ChatActionTests(unittest.TestCase):
    execute = classmethod(LeaderboardBotTests.execute.__func__)
    sql = classmethod(LeaderboardBotTests.sql.__func__)
    @classmethod
    def setUpClass(cls):
        LeaderboardBotTests.setUpClass.__func__(cls)
        cls.sql("ALTER TABLE profiles ADD game_credits integer DEFAULT 1, ADD bonus_credits integer DEFAULT 0, ADD premium_until timestamptz, ADD unlimited_lives_until timestamptz, ADD banned_until timestamptz, ADD accepts_game_invites boolean DEFAULT true; CREATE TABLE global_chat(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,bot_id uuid,username text,message text,created_at timestamptz DEFAULT now(),is_deleted boolean DEFAULT false); CREATE TABLE game_rooms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_code text,host_id uuid,game_mode text,status text DEFAULT 'waiting',max_players integer DEFAULT 2,countdown_started_at timestamptz,created_at timestamptz DEFAULT now()); CREATE TABLE game_participants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_id uuid,user_id uuid,score integer,is_bot boolean,is_ready boolean); GRANT ALL ON profiles,global_chat,game_rooms,game_participants TO service_role;")
        files=sorted((ROOT/'supabase/migrations').glob('*.sql'))
        cls.sql(next(p.read_text() for p in files if 'CREATE TABLE public.bot_chat_actions' in p.read_text()))
        for p in files:
            if 'DO $fix$' in p.read_text() and 'perform_bot_chat_action' in p.read_text(): cls.sql(p.read_text())
        cls.sql("CREATE TABLE bot_chat_sessions(id uuid DEFAULT gen_random_uuid(),mode text,started_at timestamptz); CREATE TABLE user_presence(user_id uuid,is_online boolean);")
        cls.sql(next(p.read_text() for p in files if 'v_chance := 1;' in p.read_text()))
        for p in files:
            if 'DO $schedule$' in p.read_text() or 'DO $code$' in p.read_text(): cls.sql(p.read_text())
        cls.sql("ALTER POLICY own_bot_chat_actions ON bot_chat_actions USING((SELECT auth.uid())=user_id);")
        cls.bot=cls.sql("SELECT id FROM leaderboard_bots ORDER BY id LIMIT 1;")
    @classmethod
    def tearDownClass(cls): LeaderboardBotTests.tearDownClass.__func__(cls)
    def setUp(self):
        self.sql("TRUNCATE bot_chat_sessions,user_presence,bot_chat_actions,game_participants,game_rooms,global_chat,notifications,profiles CASCADE;")
        self.sql(f"INSERT INTO profiles(id,username) VALUES('{A}','a'),('{B}','b');")
    def message(self,text='davet gönder',user=A):
        return self.sql(f"INSERT INTO global_chat(user_id,username,message) VALUES('{user}','a','{text}') RETURNING id;")
    def action(self,msg,action='invite',code=None):
        value=f"'{code}'" if code else 'NULL'
        return self.sql(f"SET ROLE service_role; SELECT perform_bot_chat_action('{msg}','{self.bot}','{action}',{value})->>'result';")
    def room(self,owner=A):
        room=self.sql(f"INSERT INTO game_rooms(room_code,host_id,game_mode) VALUES('ABC123','{owner}','private-room') RETURNING id;")
        self.sql(f"INSERT INTO game_participants(room_id,user_id,is_bot,is_ready) VALUES('{room}','{owner}',false,false);")
        return room
    def test_requested_invite_is_real_and_only_once(self):
        msg=self.message()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(lambda _:self.action(msg),range(2))),['invited','invited'])
        self.assertEqual(self.sql(f"SELECT count(*) FROM notifications WHERE user_id='{A}' AND related_id='bot:{self.bot}' AND type='room_invite';"),'1')
    def test_own_room_code_joins_once_without_reading_up_other_people(self):
        room=self.room();msg=self.message('çınar ABC123 gel')
        self.assertEqual(self.action(msg,'join','ABC123'),'joined')
        self.assertEqual(self.action(msg,'join','ABC123'),'joined')
        self.assertEqual(self.sql(f"SELECT count(*) FROM game_participants WHERE room_id='{room}' AND is_bot AND is_ready;"),'1')
        self.assertEqual(self.sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{B}'; SELECT count(*) FROM bot_chat_actions;"),'0')
        self.assertEqual(self.sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{A}'; SELECT count(*) FROM bot_chat_actions;"),'1')
    def test_other_players_code_is_not_permission_to_join(self):
        self.room(B)
        self.assertEqual(self.action(self.message('ABC123'),'join','ABC123'),'room_not_owned')
    def test_closed_full_and_missing_host_rooms_do_not_join(self):
        for condition,result in [("UPDATE game_rooms SET status='finished'",'room_closed'),("INSERT INTO game_participants(room_id,user_id,is_bot) SELECT id,'"+B+"',false FROM game_rooms",'room_full'),("DELETE FROM game_participants",'host_missing')]:
            self.setUp();self.room();self.sql(condition)
            self.assertEqual(self.action(self.message('ABC123'),'join','ABC123'),result)
    def test_code_must_be_in_real_recent_message(self):
        self.room()
        self.assertEqual(self.action(self.message(),'join','ABC123'),'invalid_code')
        msg=self.message('ABC123');self.sql(f"UPDATE global_chat SET created_at=now()-interval '7 minutes' WHERE id='{msg}';")
        self.assertEqual(self.action(msg,'join','ABC123'),'expired')
    def test_credit_null_dates_and_disabled_invites(self):
        self.sql("UPDATE profiles SET game_credits=0,bonus_credits=0;")
        self.assertEqual(self.action(self.message()),'no_credit')
        self.sql("UPDATE profiles SET premium_until=now()+interval '1 day';")
        self.assertEqual(self.action(self.message()),'invited')
        self.sql("UPDATE profiles SET accepts_game_invites=false;")
        self.assertEqual(self.action(self.message()),'invites_disabled')
    def test_public_and_signed_in_cannot_perform_actions(self):
        msg=self.message()
        for role in ['anon','authenticated']:
            with self.assertRaises(subprocess.CalledProcessError):
                self.sql(f"SET ROLE {role}; SELECT perform_bot_chat_action('{msg}','{self.bot}','invite',NULL);")
    def test_fresh_messages_cannot_spam_invites(self):
        self.assertEqual(self.action(self.message()),'invited')
        self.assertEqual(self.action(self.message()),'recent')
    def test_explicit_invite_and_bare_code_are_prioritized_after_bot_message(self):
        for text in ['çınar davet gönder','ABC123']:
            self.setUp();self.message(text)
            self.sql(f"UPDATE global_chat SET created_at='2026-12-21 10:00Z'; INSERT INTO global_chat(bot_id,username,message,created_at) VALUES('{self.bot}','çınar','selam','2026-12-21 10:01Z');")
            self.assertEqual(self.sql("SELECT coalesce(plan_bot_chat('2026-12-21 10:02Z',0.99),'none');"),'reply')
    def test_game_requests_keep_night_and_gap_limits(self):
        self.message('davet gönder');self.sql("UPDATE global_chat SET created_at='2026-12-21 00:00Z';")
        self.assertEqual(self.sql("SELECT coalesce(plan_bot_chat('2026-12-21 00:01Z',0),'none');"),'none')
        self.sql("UPDATE global_chat SET created_at='2026-12-21 10:00Z'; INSERT INTO bot_chat_sessions(mode,started_at) VALUES('reply','2026-12-21 10:00:55Z');")
        self.assertEqual(self.sql("SELECT coalesce(plan_bot_chat('2026-12-21 10:01Z',0),'none');"),'none')

if __name__=='__main__': unittest.main()