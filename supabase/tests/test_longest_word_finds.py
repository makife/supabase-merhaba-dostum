"""Exercise the actual longest-word migrations in an isolated PostgreSQL cluster."""
import concurrent.futures
import os
from pathlib import Path
import pwd
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
A = '00000000-0000-4000-8000-000000000001'
B = '00000000-0000-4000-8000-000000000002'
GRID = "ARRAY['K','İ','T','A','P','A','A','A','A','A','A','A','A','A','A','A']"

class LongestWordFindTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = Path(tempfile.mkdtemp(prefix='longest-word-pg-'))
        cls.prefix = []
        if os.geteuid() == 0:
            account = pwd.getpwnam('nobody')
            os.chown(cls.folder, account.pw_uid, account.pw_gid)
            cls.prefix = ['runuser', '-u', 'nobody', '--']
        cls.data = cls.folder/'data'
        cls.execute(['initdb', '-D', str(cls.data), '-A', 'trust', '-U', 'longest_test', '--no-locale', '--encoding=UTF8'])
        cls.execute(['pg_ctl', '-D', str(cls.data), '-l', str(cls.folder/'server.log'), '-o', f'-k {cls.folder} -p 55449 -h ""', 'start'])
        cls.sql("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE TABLE profiles(id uuid PRIMARY KEY); CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;")
        for name in ['20261229101732_1b8614c9-02ec-4d59-8d19-88f8cc415e71.sql', '20261229101819_07fce82c-467b-4304-afbe-eb4fedb08d17.sql', '20261230051118_336b62db-40f1-4f91-92c4-81b8ca8f2999.sql']:
            cls.sql((ROOT/'supabase/migrations'/name).read_text())
        cls.sql(f"INSERT INTO profiles VALUES('{A}'),('{B}');")

    @classmethod
    def execute(cls, command, **kwargs):
        command[0] = str(Path(shutil.which(command[0])).resolve())
        env = {k:v for k,v in os.environ.items() if not k.startswith('PG')}
        return subprocess.run(cls.prefix+command, env=env, check=True, text=True, capture_output=True, **kwargs)

    @classmethod
    def sql(cls, query):
        return cls.execute(['psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', str(cls.folder), '-p', '55449', '-U', 'longest_test', '-d', 'postgres'], input=query).stdout.strip()

    @classmethod
    def tearDownClass(cls):
        cls.execute(['pg_ctl', '-D', str(cls.data), 'stop', '-m', 'fast'])
        shutil.rmtree(cls.folder)

    def setUp(self):
        self.sql('TRUNCATE longest_word_finds,longest_word_find_totals;')

    def as_user(self, user, query):
        return self.sql(f"SET ROLE authenticated; SET request.jwt.claim.sub='{user}'; {query}")

    def record(self, user=A, key=None, grid=GRID, word='KİTAP'):
        return self.as_user(user, f"SELECT record_longest_word_find('{key or 'local:'+A}',{grid},'{word}');")

    def test_zero_then_one_and_repeated_same_grid_counts_once(self):
        self.assertEqual(self.as_user(A, f"SELECT get_longest_word_find_count('{A}');"), '0')
        self.assertEqual(self.record(), 't')
        self.assertEqual(self.record(word='KİTAA'), 'f')
        self.assertEqual(self.as_user(A, f"SELECT get_longest_word_find_count('{A}');"), '1')

    def test_changed_grid_and_new_match_each_add_one(self):
        self.record()
        self.record(grid=GRID.replace("'P'", "'B'"), word='KİTAB')
        self.record(key='local:'+B)
        self.assertEqual(self.as_user(A, f"SELECT get_longest_word_find_count('{A}');"), '3')

    def test_room_and_tournament_modes_share_same_rule(self):
        for mode in ['room','tournament']:
            self.assertEqual(self.record(key=mode+':'+A), 't')
            self.assertEqual(self.record(key=mode+':'+A), 'f')
        self.assertEqual(self.as_user(A, f"SELECT get_longest_word_find_count('{A}');"), '2')

    def test_two_players_are_independent_and_only_own_records_are_visible(self):
        self.record(A)
        self.record(B)
        self.assertEqual(self.as_user(A, 'SELECT count(*) FROM longest_word_finds;'), '1')
        self.assertEqual(self.as_user(B, f"SELECT get_longest_word_find_count('{A}');"), '1')
        self.assertEqual(self.as_user(B, f"SELECT get_longest_word_find_count('{B}');"), '1')

    def test_invalid_grid_word_or_match_never_increment(self):
        for key, grid, word in [('bad', GRID, 'KİTAP'), ('local:'+A, "ARRAY['K','İ','T']", 'KİTAP'), ('local:'+A, GRID, 'ZZZ'), ('local:'+A, GRID, 'KİT!P')]:
            with self.assertRaises(subprocess.CalledProcessError):
                self.record(key=key, grid=grid, word=word)
        self.assertEqual(self.sql('SELECT count(*) FROM longest_word_find_totals;'), '0')

    def test_cannot_write_other_player_or_change_totals(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.as_user(A, f"INSERT INTO longest_word_finds(user_id,match_key,grid_key,word) VALUES('{B}','local:{A}',repeat('a',32),'KİTAP');")
        for query in [f"INSERT INTO longest_word_find_totals(user_id,total) VALUES('{A}',100);", 'UPDATE longest_word_find_totals SET total=100;', 'DELETE FROM longest_word_finds;']:
            with self.assertRaises(subprocess.CalledProcessError):
                self.as_user(A, query)

    def test_anonymous_calls_are_rejected(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql(f"SET ROLE anon; SELECT get_longest_word_find_count('{A}');")
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql(f"SET ROLE authenticated; SELECT record_longest_word_find('local:{A}',{GRID},'KİTAP');")

    def test_concurrent_retries_only_increment_once(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: self.record(), range(2)))
        self.assertEqual(sorted(results), ['f','t'])
        self.assertEqual(self.as_user(A, f"SELECT get_longest_word_find_count('{A}');"), '1')

if __name__ == '__main__':
    unittest.main(verbosity=2)
