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

class RematchDatabaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = Path(tempfile.mkdtemp(prefix='rematch-pg-'))
        cls.prefix = []
        if os.geteuid() == 0:
            account = pwd.getpwnam('nobody')
            os.chown(cls.folder, account.pw_uid, account.pw_gid)
            cls.prefix = ['runuser', '-u', 'nobody', '--']
        cls.data = cls.folder / 'data'
        cls.execute(['initdb', '-D', str(cls.data), '-A', 'trust', '-U', 'rematch_test', '--no-locale', '--encoding=UTF8'])
        cls.execute(['pg_ctl', '-D', str(cls.data), '-l', str(cls.folder / 'server.log'), '-o', f'-k {cls.folder} -p 55439 -h ""', 'start'])
        cls.sql('''
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY, game_credits integer DEFAULT 5, bonus_credits integer DEFAULT 0, premium_until timestamptz, unlimited_lives_until timestamptz);
CREATE TABLE public.game_rooms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), room_code text UNIQUE, host_id uuid REFERENCES profiles(id), game_mode text NOT NULL, game_type_new text, current_grid text[], status text DEFAULT 'waiting', max_score integer, time_limit integer, max_players integer DEFAULT 2, finished_at timestamptz, countdown_started_at timestamptz, started_at timestamptz, player1_id uuid, player2_id uuid, player1_score integer DEFAULT 0, player2_score integer DEFAULT 0, winner_id uuid);
CREATE TABLE public.game_participants(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), room_id uuid REFERENCES game_rooms(id) ON DELETE CASCADE, user_id uuid REFERENCES profiles(id), score integer DEFAULT 0, is_bot boolean DEFAULT false, is_ready boolean DEFAULT false, UNIQUE(room_id,user_id));
CREATE TABLE public.rematch_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), room_code text, from_user_id uuid REFERENCES profiles(id), to_user_id uuid REFERENCES profiles(id), status text DEFAULT 'pending', game_type text, created_at timestamptz DEFAULT now(), responded_at timestamptz);
CREATE TABLE public.rematch_opt_outs(user_id uuid, opt_out_until timestamptz, updated_at timestamptz);
CREATE TABLE public.game_words(room_id uuid);
CREATE TABLE public.game_history(room_id uuid);
CREATE FUNCTION public.test_capacity() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF (SELECT count(*) FROM public.game_participants WHERE room_id=NEW.room_id)>=2 THEN
    UPDATE public.game_rooms SET status='active',started_at=now() WHERE id=NEW.room_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER test_capacity AFTER INSERT ON public.game_participants FOR EACH ROW EXECUTE FUNCTION public.test_capacity();
CREATE FUNCTION public.test_ready() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
  IF NEW.is_ready AND (SELECT count(*) FROM public.game_participants WHERE room_id=NEW.room_id AND is_ready)>=2 THEN
    UPDATE public.game_rooms SET status='active',countdown_started_at=now() WHERE id=NEW.room_id AND countdown_started_at IS NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER test_ready AFTER UPDATE OF is_ready ON public.game_participants FOR EACH ROW EXECUTE FUNCTION public.test_ready();
''')
        # Load the base pair, then subsequent replacements of either actual function.
        migrations = sorted((ROOT / 'supabase/migrations').glob('*.sql'))
        base = next(p for p in reversed(migrations) if 'CREATE OR REPLACE FUNCTION public.send_rematch_request' in p.read_text() and 'CREATE OR REPLACE FUNCTION public.accept_rematch_request' in p.read_text())
        for migration in migrations[migrations.index(base):]:
            source = migration.read_text()
            if 'CREATE OR REPLACE FUNCTION public.send_rematch_request' in source or 'CREATE OR REPLACE FUNCTION public.accept_rematch_request' in source:
                cls.sql(source)

    @classmethod
    def tearDownClass(cls):
        cls.execute(['pg_ctl', '-D', str(cls.data), 'stop', '-m', 'fast'])
        shutil.rmtree(cls.folder)

    @classmethod
    def execute(cls, command, **kwargs):
        command[0] = str(Path(shutil.which(command[0])).resolve())
        return subprocess.run(cls.prefix + command, check=True, text=True, capture_output=True, **kwargs)

    @classmethod
    def sql(cls, query, actor=None):
        if actor:
            query = f"SET request.jwt.claim.sub='{actor}';\n" + query
        command = ['psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', str(cls.folder), '-p', '55439', '-U', 'rematch_test', '-d', 'postgres']
        return cls.execute(command, input=query).stdout.strip()

    def setUp(self):
        self.sql('TRUNCATE rematch_requests,game_participants,game_rooms,profiles,rematch_opt_outs CASCADE;')
        self.sql(f"INSERT INTO profiles(id) VALUES('{A}'),('{B}'),('{C}');")

    def send(self, actor, opponent, mode='timed', letter='A'):
        return json.loads(self.sql(f"SELECT public.send_rematch_request('{opponent}','{mode}',array_fill('{letter}'::text,ARRAY[16]));", actor))

    def accept(self, actor, request):
        return json.loads(self.sql(f"SELECT public.accept_rematch_request('{request}');", actor))

    def parallel(self, *functions):
        barrier = threading.Barrier(len(functions))
        def start(fn):
            barrier.wait()
            return fn()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(start, functions))

    def test_simultaneous_send_timed_and_score_use_one_grid(self):
        for mode in ('timed','score'):
            for _ in range(5):
                self.setUp()
                results = self.parallel(lambda: self.send(A,B,mode,'A'), lambda: self.send(B,A,mode,'B'))
                self.assertEqual(results[0]['room_id'],results[1]['room_id'])
                self.assertEqual(sum(r['matched'] for r in results),1)
                self.assertEqual(self.sql('SELECT count(*) FROM game_rooms;'),'1')
                self.assertEqual(self.sql('SELECT count(*) FROM game_participants WHERE is_ready;'),'2')
                self.assertEqual(self.sql('SELECT count(*) FROM rematch_requests WHERE status=\'accepted\';'),'1')
                first = next(r for r in results if not r['matched'])
                actor = A if results[0] is first else B
                retry = self.send(actor, B if actor == A else A, mode,'Z')
                self.assertEqual(retry['room_id'],first['room_id'])
                self.assertEqual(self.sql('SELECT current_grid[1] FROM game_rooms;'),'A' if actor==A else 'B')

    def test_pending_retry_preserves_request_and_grid(self):
        first=self.send(A,B,letter='A')
        second=self.send(A,B,letter='Z')
        self.assertEqual(first,second)
        self.assertEqual(self.sql('SELECT current_grid[1] FROM game_rooms;'),'A')

    def test_single_accept_is_idempotent_and_keeps_countdown(self):
        request=self.send(A,B)
        first=self.accept(B,request['request_id'])
        countdown=self.sql('SELECT countdown_started_at FROM game_rooms;')
        second=self.accept(B,request['request_id'])
        self.assertEqual(first['room_id'],second['room_id'])
        self.assertEqual(countdown,self.sql('SELECT countdown_started_at FROM game_rooms;'))

    def test_accept_populates_both_players_without_old_result_or_scores(self):
        for sender, receiver in ((A, B), (B, A)):
            for mode in ('timed', 'score'):
                self.setUp()
                request = self.send(sender, receiver, mode)
                self.accept(receiver, request['request_id'])
                result = json.loads(self.sql('SELECT row_to_json(r) FROM game_rooms r;'))
                self.assertEqual(result['player1_id'], sender)
                self.assertEqual(result['player2_id'], receiver)
                self.assertEqual(result['status'], 'active')
                self.assertIsNotNone(result['countdown_started_at'])
                self.assertEqual((result['player1_score'], result['player2_score']), (0, 0))
                self.assertIsNone(result['winner_id'])
                self.assertIsNone(result['finished_at'])

    def test_matched_retry_preserves_players_countdown_and_in_progress_scores(self):
        request = self.send(A, B)
        self.accept(B, request['request_id'])
        self.sql('UPDATE game_rooms SET player1_score=37,player2_score=19;')
        before = self.sql('SELECT row_to_json(r) FROM game_rooms r;')
        self.accept(B, request['request_id'])
        self.send(A, B)
        self.assertEqual(before, self.sql('SELECT row_to_json(r) FROM game_rooms r;'))

    def test_legacy_crossed_requests_accept_concurrently_into_same_room(self):
        first=self.send(A,B,letter='A')
        second=json.loads(self.sql(f"""
WITH r AS (INSERT INTO game_rooms(host_id,room_code,game_mode,game_type_new,current_grid,status)
VALUES('{B}','SECOND','private-room-timed','timed',array_fill('B'::text,ARRAY[16]),'waiting') RETURNING id)
INSERT INTO game_participants(room_id,user_id,is_ready) SELECT id,'{B}',true FROM r;
INSERT INTO rematch_requests(room_code,from_user_id,to_user_id,game_type,created_at)
VALUES('SECOND','{B}','{A}','timed',now()+interval '1 millisecond') RETURNING json_build_object('request_id',id);
"""))
        results=self.parallel(lambda: self.accept(B,first['request_id']),lambda: self.accept(A,second['request_id']))
        self.assertEqual(results[0]['room_id'],first['room_id'])
        self.assertEqual(results[1]['room_id'],first['room_id'])
        self.assertEqual(self.sql('SELECT count(DISTINCT room_code) FROM rematch_requests;'),'1')
        self.assertEqual(self.sql('SELECT count(*) FROM game_rooms;'),'1')
        self.assertEqual(self.sql('SELECT current_grid[1] FROM game_rooms;'),'A')

    def test_expired_and_rejected_requests_cannot_be_accepted(self):
        request=self.send(A,B)
        self.sql(f"UPDATE rematch_requests SET created_at=now()-interval '31 seconds' WHERE id='{request['request_id']}';")
        self.assertEqual(self.accept(B,request['request_id'])['status'],'expired')
        self.sql(f"UPDATE rematch_requests SET created_at=now(),status='rejected' WHERE id='{request['request_id']}';")
        self.assertEqual(self.accept(B,request['request_id'])['status'],'expired')
        self.assertEqual(self.sql('SELECT count(*) FROM game_participants;'),'1')

    def test_only_receiver_can_accept_and_anonymous_cannot_send(self):
        request=self.send(A,B)
        with self.assertRaises(subprocess.CalledProcessError):
            self.accept(C,request['request_id'])
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql(f"SELECT public.send_rematch_request('{B}','timed',array_fill('A'::text,ARRAY[16]));")
        self.assertEqual(self.sql('SELECT count(*) FROM game_participants;'),'1')

    def test_play_access_checked_on_server_and_unlimited_allowed(self):
        self.sql(f"UPDATE profiles SET game_credits=0 WHERE id='{B}';")
        request=self.send(A,B)
        with self.assertRaises(subprocess.CalledProcessError):
            self.accept(B,request['request_id'])
        with self.assertRaises(subprocess.CalledProcessError):
            self.send(B,A)
        self.sql(f"UPDATE profiles SET unlimited_lives_until=now()+interval '1 hour' WHERE id='{B}';")
        self.assertEqual(self.accept(B,request['request_id'])['status'],'accepted')

    def test_invalid_grid_and_opted_out_opponent_are_rejected(self):
        with self.assertRaises(subprocess.CalledProcessError):
            self.sql(f"SELECT public.send_rematch_request('{B}','timed',ARRAY['A']);",A)
        self.sql(f"INSERT INTO rematch_opt_outs VALUES('{B}',now()+interval '1 minute',now());")
        with self.assertRaises(subprocess.CalledProcessError):
            self.send(A,B)
        self.assertEqual(self.sql('SELECT count(*) FROM game_rooms;'),'0')

if __name__ == '__main__':
    unittest.main(verbosity=2)
