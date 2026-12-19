CREATE TABLE public.leaderboard_award_tickets(ticket_hash text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.leaderboard_award_tickets TO service_role;
ALTER TABLE public.leaderboard_award_tickets ENABLE ROW LEVEL SECURITY;
CREATE INDEX leaderboard_award_tickets_created_idx ON public.leaderboard_award_tickets(created_at);
CREATE FUNCTION public.consume_leaderboard_award_ticket(ticket text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE accepted boolean;
BEGIN
 DELETE FROM public.leaderboard_award_tickets WHERE ticket_hash=md5(ticket) AND created_at>now()-interval '5 minutes' RETURNING true INTO accepted;
 RETURN coalesce(accepted,false);
END $$;
REVOKE ALL ON FUNCTION public.consume_leaderboard_award_ticket(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consume_leaderboard_award_ticket(text) TO service_role;
CREATE FUNCTION public.dispatch_leaderboard_awards() RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ticket text:=gen_random_uuid()::text; request_id bigint;
BEGIN
 DELETE FROM public.leaderboard_award_tickets WHERE created_at<now()-interval '1 day';
 INSERT INTO public.leaderboard_award_tickets(ticket_hash) VALUES(md5(ticket));
 SELECT net.http_post(url:='https://nnlvtqmuwmrqfinsgvwc.supabase.co/functions/v1/award-leaderboard-prizes',headers:=jsonb_build_object('Content-Type','application/json','X-Scheduler-Ticket',ticket),body:='{}'::jsonb) INTO request_id;
 RETURN request_id;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_leaderboard_awards() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.alter_job(jobid,command:='SELECT public.dispatch_leaderboard_awards();') FROM cron.job WHERE jobname='award-leaderboard-prizes';