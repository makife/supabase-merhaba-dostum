"""Günlük oyun sıralaması ve ödül kuralları; izole yerel PostgreSQL'de gerçek migration'larla.
Usage: python3 supabase/tests/test_daily_challenge_bots.py
"""
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import test_leaderboard_bots as base

ROOT, A, B = base.ROOT, base.A, base.B

DAYS = [f'2026-02-{d:02d}' for d in range(1, 29)]
RANGES = {'puzzle': (15, 20), 'reaktor': (17, 25), 'neon_blitz': (12, 19), 'memory': (8, 11), 'kelime_avi': (9, 15)}


class DailyChallengeBotTests(base.LeaderboardBotTests):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.sql("CREATE TABLE challenge_scores(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,challenge_type text NOT NULL,score numeric NOT NULL,words_found integer NOT NULL DEFAULT 0,date date NOT NULL,username text NOT NULL,avatar_url text,created_at timestamptz NOT NULL DEFAULT now(),moves_count integer,time_seconds integer);")
        override = os.environ.get('DAILY_CHALLENGE_MIGRATION')
        source = Path(override).read_text() if override else next(
            p.read_text() for p in sorted((ROOT/'supabase/migrations').glob('*.sql'), reverse=True)
            if 'FUNCTION public.daily_challenge_bot_scores' in p.read_text())
        # Yayın gününü geçmişe al: tüm test günleri kapanmış günlerdir.
        cls.sql(source.replace("date '2026-12-30'", "date '2026-02-01'"))

    def setUp(self):
        self.sql('TRUNCATE challenge_scores;')

    def human(self, user, kind, score, day):
        self.sql(f"INSERT INTO challenge_scores(user_id,challenge_type,score,date,username,created_at) VALUES('{user}','{kind}',{score},'{day}','Gercek','{day}T12:00:00Z');")

    def closed(self, kind, day):
        return f"daily_challenge_bot_scores('{kind}','{day}','2026-12-01')"

    def test_player_counts_stay_in_range_and_change_by_day(self):
        for kind, (low, high) in RANGES.items():
            counts = {int(self.sql(f"SELECT count(*) FROM {self.closed(kind, day)};")) for day in DAYS}
            self.assertTrue(low <= min(counts) and max(counts) <= high, (kind, counts))
            self.assertGreater(len(counts), 2, kind)

    def test_players_join_through_the_day_and_scores_never_change(self):
        q = "SELECT count(*) FROM daily_challenge_bot_scores('puzzle','2026-02-01','{}');"
        counts = [int(self.sql(q.format(t))) for t in ['2026-01-31T20:59:00Z', '2026-02-01T09:00:00Z', '2026-02-01T21:00:00Z', '2026-02-09T00:00:00Z']]
        self.assertEqual(counts[0], 0)
        self.assertTrue(0 < counts[1] < counts[2] == counts[3], counts)
        self.assertEqual(self.sql("SELECT count(*) FROM daily_challenge_bot_scores('puzzle','2026-02-01','2026-02-01T09:00:00Z') a LEFT JOIN daily_challenge_bot_scores('puzzle','2026-02-01','2026-02-02') b USING(user_id,score,played_at) WHERE b.user_id IS NULL;"), '0')

    def test_scores_follow_each_games_own_rules(self):
        for day in DAYS[:10]:
            self.assertEqual(self.sql(f"SELECT count(*) FROM {self.closed('puzzle', day)} WHERE score<>moves_count+time_seconds/5.0 OR words_found<>moves_count OR moves_count<34;"), '0')
            self.assertEqual(self.sql(f"SELECT count(*) FROM {self.closed('neon_blitz', day)} WHERE words_found<>score-1 OR score NOT BETWEEN 2 AND 17;"), '0')
            self.assertEqual(self.sql(f"SELECT count(*) FROM {self.closed('reaktor', day)} WHERE score%10<>0 OR score NOT BETWEEN 40 AND 1940;"), '0')
            self.assertEqual(self.sql(f"SELECT count(*) FROM {self.closed('kelime_avi', day)} WHERE score%4<>0 OR words_found<3;"), '0')
            self.assertEqual(self.sql(f"SELECT count(*) FROM {self.closed('memory', day)} WHERE score>0 AND 10000/(score*words_found)>90;"), '0')

    def test_real_player_who_beats_everyone_wins_the_prize(self):
        for kind, score in [('puzzle', 26), ('reaktor', 2300), ('kelime_avi', 6000)]:
            self.setUp()
            self.human(A, kind, score, '2026-02-10')
            self.assertEqual(self.sql(f"SELECT user_id FROM daily_challenge_winner('{kind}','2026-02-10');"), A, kind)

    def test_prize_goes_to_nobody_when_a_pool_player_is_first(self):
        for kind, score in [('puzzle', 400), ('reaktor', 10), ('kelime_avi', 4)]:
            self.setUp()
            self.human(A, kind, score, '2026-02-10')
            first = self.sql(f"SELECT score FROM {self.closed(kind, '2026-02-10')} ORDER BY score {'ASC' if kind == 'puzzle' else 'DESC'} LIMIT 1;")
            row = self.sql(f"SELECT (user_id IS NULL)::text||':'||score FROM daily_challenge_winner('{kind}','2026-02-10');")
            self.assertEqual(row, f'true:{first}')

    def test_puzzle_prize_goes_to_the_lowest_score(self):
        self.human(A, 'puzzle', 30, '2026-01-15')
        self.human(B, 'puzzle', 90, '2026-01-15')
        self.human('00000000-0000-0000-0000-000000000003', 'puzzle', 0, '2026-01-15')
        self.assertEqual(self.sql("SELECT user_id FROM daily_challenge_winner('puzzle','2026-01-15');"), A)

    def test_days_before_launch_are_untouched(self):
        self.assertEqual(self.sql(f"SELECT count(*) FROM {self.closed('puzzle', '2026-01-31')};"), '0')

    def test_only_the_award_job_can_ask_for_the_winner(self):
        self.assertEqual(self.sql("SELECT has_function_privilege('authenticated','daily_challenge_winner(text,date)','EXECUTE')::text||has_function_privilege('anon','daily_challenge_leaderboard(text,date)','EXECUTE')::text||has_function_privilege('authenticated','daily_challenge_leaderboard(text,date)','EXECUTE')::text;"), 'falsefalsetrue')


# Yalnız bu dosyanın kuralları çalışsın; temel sınıfın testleri kendi dosyasında.
for name in unittest.TestLoader().getTestCaseNames(base.LeaderboardBotTests):
    setattr(DailyChallengeBotTests, name, None)

if __name__ == '__main__':
    unittest.main()
