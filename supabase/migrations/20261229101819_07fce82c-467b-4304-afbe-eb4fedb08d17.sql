CREATE TABLE public.longest_word_find_totals (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 total bigint NOT NULL DEFAULT 0 CHECK(total>=0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.longest_word_find_totals TO authenticated;
GRANT ALL ON public.longest_word_find_totals TO service_role;
ALTER TABLE public.longest_word_find_totals ENABLE ROW LEVEL SECURITY;
CREATE POLICY longest_word_totals_read ON public.longest_word_find_totals FOR SELECT TO authenticated USING(true);

GRANT INSERT ON public.longest_word_finds TO authenticated;
ALTER POLICY longest_word_finds_read_own ON public.longest_word_finds USING(user_id=(SELECT auth.uid()));
CREATE POLICY longest_word_finds_insert_own ON public.longest_word_finds FOR INSERT TO authenticated WITH CHECK(user_id=(SELECT auth.uid()));
ALTER TABLE public.longest_word_finds ADD CONSTRAINT longest_word_find_word_valid CHECK(word ~ '^[A-ZÇĞIİÖŞÜ]{3,16}$');
ALTER TABLE public.longest_word_finds ADD CONSTRAINT longest_word_find_grid_key_valid CHECK(grid_key ~ '^[0-9a-f]{32}$');
ALTER FUNCTION public.record_longest_word_find(text,text[],text) SECURITY INVOKER;

CREATE FUNCTION public.increment_longest_word_find_total() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO public.longest_word_find_totals(user_id,total,updated_at) VALUES(NEW.user_id,1,now())
 ON CONFLICT(user_id) DO UPDATE SET total=longest_word_find_totals.total+1,updated_at=now();
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.increment_longest_word_find_total() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER longest_word_find_increment AFTER INSERT ON public.longest_word_finds FOR EACH ROW EXECUTE FUNCTION public.increment_longest_word_find_total();

CREATE OR REPLACE FUNCTION public.get_longest_word_find_count(p_user_id uuid)
RETURNS bigint LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT total FROM public.longest_word_find_totals WHERE user_id=p_user_id),0);
END; $$;
REVOKE ALL ON FUNCTION public.get_longest_word_find_count(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_longest_word_find_count(uuid) TO authenticated;