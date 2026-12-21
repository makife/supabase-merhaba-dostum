ALTER TABLE public.bot_push_invites ADD COLUMN invite_slot smallint NOT NULL DEFAULT 1;
ALTER TABLE public.bot_push_invites DROP CONSTRAINT bot_push_invites_pkey;
ALTER TABLE public.bot_push_invites ADD PRIMARY KEY(user_id,invite_date,invite_slot);
REVOKE ALL ON public.bot_push_invites FROM anon,authenticated;
GRANT ALL ON public.bot_push_invites TO service_role;
CREATE FUNCTION public.validate_bot_push_invite_slot() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.invite_slot NOT IN (1,2) THEN RAISE EXCEPTION 'Bot push invite slot must be 1 or 2'; END IF; RETURN NEW; END; $$;
CREATE TRIGGER validate_bot_push_invite_slot BEFORE INSERT OR UPDATE ON public.bot_push_invites FOR EACH ROW EXECUTE FUNCTION public.validate_bot_push_invite_slot();
REVOKE ALL ON FUNCTION public.validate_bot_push_invite_slot() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.prepare_bot_push_invites(p_now timestamptz DEFAULT now()) RETURNS TABLE(receiver_id uuid,bot_name text,bot_id uuid,notification_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE local_now timestamp := p_now AT TIME ZONE 'Europe/Istanbul'; d date := local_now::date; r record; b record; n uuid; sent_count integer; first_at timestamptz; first_bot uuid; next_slot smallint; inserted_count integer;
BEGIN
IF extract(hour FROM local_now)<9 OR extract(hour FROM local_now)>=22 THEN RETURN; END IF;
FOR r IN SELECT p.id FROM public.profiles p WHERE p.accepts_game_invites=true AND nullif(trim(p.push_token),'') IS NOT NULL AND (p.banned_until IS NULL OR p.banned_until<p_now) AND p.last_seen<p_now-interval '30 minutes' AND p.last_seen>p_now-interval '7 days' AND NOT EXISTS(SELECT 1 FROM public.user_presence u WHERE u.user_id=p.id AND u.is_online=true AND u.last_seen>(p_now-interval '2 minutes') AT TIME ZONE 'UTC') AND (('x'||substr(md5(p.id::text||d::text||':chance'),1,8))::bit(32)::bigint %100)<40 AND 9+(('x'||substr(md5(p.id::text||d::text||':hour'),1,8))::bit(32)::bigint %13)<=extract(hour FROM local_now) AND (SELECT count(*) FROM public.bot_push_invites i WHERE i.user_id=p.id AND i.invite_date=d)<2 ORDER BY p.id
LOOP
IF NOT pg_try_advisory_xact_lock(hashtextextended('bot-push:'||r.id::text||':'||d::text,0)) THEN CONTINUE; END IF;
SELECT count(*),min(i.created_at) INTO sent_count,first_at FROM public.bot_push_invites i WHERE i.user_id=r.id AND i.invite_date=d;
IF sent_count>=2 THEN CONTINUE; END IF;
first_bot:=NULL;
IF sent_count=1 THEN
IF p_now<first_at+interval '4 hours' OR (('x'||substr(md5(r.id::text||d::text||':second-chance'),1,8))::bit(32)::bigint %100)>=20 THEN CONTINUE; END IF;
SELECT i.bot_id INTO first_bot FROM public.bot_push_invites i WHERE i.user_id=r.id AND i.invite_date=d ORDER BY i.invite_slot LIMIT 1;
END IF;
next_slot:=sent_count+1;
SELECT l.id,l.username INTO b FROM public.leaderboard_bots l WHERE first_bot IS NULL OR l.id<>first_bot ORDER BY md5(l.id::text||r.id::text||d::text||':'||next_slot::text) LIMIT 1;
IF b.id IS NULL THEN CONTINUE; END IF;
n:=gen_random_uuid();
INSERT INTO public.bot_push_invites(user_id,invite_date,invite_slot,bot_id,notification_id,created_at,updated_at) VALUES(r.id,d,next_slot,b.id,n,p_now,p_now) ON CONFLICT DO NOTHING;
GET DIAGNOSTICS inserted_count=ROW_COUNT; IF inserted_count=0 THEN CONTINUE; END IF;
INSERT INTO public.notifications(id,user_id,type,message,related_id,is_read,created_at) VALUES(n,r.id,'room_invite',b.username||' seni oyuna davet ediyor!','bot:'||b.id::text,false,p_now);
receiver_id:=r.id; bot_name:=b.username; bot_id:=b.id; notification_id:=n; RETURN NEXT;
inserted_count := (SELECT count(*) FROM public.bot_push_invites i WHERE i.created_at=p_now AND i.invite_date=d);
IF inserted_count>=100 THEN EXIT; END IF;
END LOOP;
END; $$;
REVOKE ALL ON FUNCTION public.prepare_bot_push_invites(timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_bot_push_invites(timestamptz) TO service_role;