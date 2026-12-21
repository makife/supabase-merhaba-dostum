"""Exercise actual score badge award SQL in an isolated PostgreSQL cluster."""
import os
import pwd
import shutil
import tempfile
import unittest
from pathlib import Path
from test_leaderboard_bots import LeaderboardBotTests, ROOT

os.environ['PGSSLMODE'] = 'disable'

class ScoreBadgeTests(LeaderboardBotTests):
    @classmethod
    def setUpClass(cls):
        cls.folder = Path(tempfile.mkdtemp(prefix='score-badges-pg-'))
        cls.prefix = []
        if os.geteuid() == 0:
            account = pwd.getpwnam('nobody')
            os.chown(cls.folder, account.pw_uid, account.pw_gid)
            cls.prefix = ['runuser', '-u', 'nobody', '--']
        cls.data = cls.folder / 'data'
        cls.execute(['initdb', '-D', str(cls.data), '-A', 'trust', '-U', 'leader_test', '--no-locale', '--encoding=UTF8'])
        cls.execute(['pg_ctl', '-D', str(cls.data), '-l', str(cls.folder / 'server.log'), '-o', f'-k {cls.folder} -p 55440 -h ""', 'start'])
        columns = 'total_games,total_score,win_streak,total_words_created,longest_word_length,tournament_wins,degistir_joker_used,fisilida_joker_used,senyaz_joker_used,vs_bot_games,private_room_games,random_match_games,wins,fastest_word_time'.split(',')
        cls.sql('CREATE TABLE profiles(id uuid PRIMARY KEY,premium_until timestamptz,' + ','.join(c + ' integer DEFAULT 0' for c in columns) + '); CREATE TABLE badges(id uuid PRIMARY KEY,name text,condition_type text,condition_value integer); CREATE TABLE user_badges(user_id uuid,badge_id uuid,UNIQUE(user_id,badge_id)); CREATE TABLE notifications(user_id uuid,type text,message text,related_id text);')
        files = sorted((ROOT / 'supabase/migrations').glob('*.sql'))
        baseline = next(p.read_text() for p in reversed(files) if "IF badge_record.name = 'Milyoner' THEN" in p.read_text())
        start = baseline.index('CREATE OR REPLACE FUNCTION public.check_and_award_badges_simple')
        end = baseline.index('$function$;', start) + len('$function$;')
        cls.sql(baseline[start:end])
        cls.sql(next(p.read_text() for p in files if 'Expected existing millionaire reward branch not found' in p.read_text()))

    def setUp(self):
        self.sql("TRUNCATE profiles,badges,user_badges,notifications; INSERT INTO badges VALUES('00000000-0000-0000-0000-000000000001','Milyoner','total_score',1000000),('00000000-0000-0000-0000-000000000002','Çifte Milyoner','total_score',2000000); INSERT INTO profiles(id) VALUES('00000000-0000-0000-0000-000000000010');")

    def award(self, score, premium='NULL', repeats=1):
        calls = "SELECT check_and_award_badges_simple('00000000-0000-0000-0000-000000000010');" * repeats
        return self.sql(f"BEGIN; UPDATE profiles SET total_score={score},premium_until={premium}; {calls} SELECT (premium_until = now() + interval '2 days')::text FROM profiles; COMMIT;").strip()

    def keep_million_already_earned(self):
        self.sql("INSERT INTO user_badges VALUES('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000001');")

    def test_below_two_million_no_new_badge_or_gift(self):
        self.keep_million_already_earned()
        self.award(1999999)
        self.assertEqual(self.sql('SELECT count(*) FROM notifications;'), '0')
        self.assertEqual(self.sql('SELECT premium_until IS NULL FROM profiles;'), 't')

    def test_exact_two_million_badge_and_two_days(self):
        self.keep_million_already_earned()
        self.assertEqual(self.award(2000000), 'true')
        self.assertEqual(self.sql("SELECT count(*) FROM user_badges WHERE badge_id='00000000-0000-0000-0000-000000000002';"), '1')
        self.assertEqual(self.sql("SELECT message FROM notifications WHERE type='premium_gift';"), '2 milyon puana ulaşmanın şerefine sana 2 gün premium üyelik hediye ediyoruz. Tadını çıkar!')

    def test_above_threshold_repeated_checks_award_once(self):
        self.keep_million_already_earned()
        self.assertEqual(self.award(2500000, repeats=3), 'true')
        self.assertEqual(self.sql("SELECT count(*) FROM notifications WHERE type='premium_gift';"), '1')

    def test_active_premium_extends_by_two_days(self):
        self.keep_million_already_earned()
        self.award(2000000, "now() + interval '7 days'")
        self.assertEqual(self.sql("SELECT premium_until > now() + interval '8 days 23 hours' AND premium_until <= now() + interval '9 days' FROM profiles;"), 't')

    def test_one_million_existing_reward_preserved(self):
        self.assertEqual(self.award(1000000, repeats=2), 'true')
        self.assertEqual(self.sql("SELECT count(*) FROM notifications WHERE type='premium_gift' AND message LIKE '1 milyon%';"), '1')
        self.assertEqual(self.sql("SELECT count(*) FROM user_badges WHERE badge_id='00000000-0000-0000-0000-000000000002';"), '0')

if __name__ == '__main__':
    names = [n for n in ScoreBadgeTests.__dict__ if n.startswith('test_')]
    result = unittest.TextTestRunner(verbosity=2).run(unittest.TestSuite(ScoreBadgeTests(n) for n in names))
    raise SystemExit(not result.wasSuccessful())