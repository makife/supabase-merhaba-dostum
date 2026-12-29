CREATE TABLE public.longest_word_finds (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 match_key text NOT NULL CHECK (length(match_key) BETWEEN 1 AND 160),
 grid_key text NOT NULL,
 word text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,match_key,grid_key)
);
GRANT SELECT ON public.longest_word_finds TO authenticated;
GRANT ALL ON public.longest_word_finds TO service_role;
ALTER TABLE public.longest_word_finds ENABLE ROW LEVEL SECURITY;
CREATE POLICY longest_word_finds_read_own ON public.longest_word_finds FOR SELECT TO authenticated USING (user_id=auth.uid());

CREATE FUNCTION public.record_longest_word_find(p_match_key text,p_grid_letters text[],p_word text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid:=auth.uid(); v_grid text; v_inserted integer;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF p_match_key IS NULL OR length(p_match_key) NOT BETWEEN 1 AND 160 OR p_match_key !~ '^(local|room|tournament):[0-9a-f-]{36}$' THEN RAISE EXCEPTION 'Invalid match key'; END IF;
 IF cardinality(p_grid_letters) IS DISTINCT FROM 16 OR EXISTS(SELECT 1 FROM unnest(p_grid_letters) AS l WHERE l IS NULL OR l !~ '^[A-ZÇĞIİÖŞÜ]$') THEN RAISE EXCEPTION 'Invalid grid'; END IF;
 IF p_word IS NULL OR p_word !~ '^[A-ZÇĞIİÖŞÜ]{3,16}$' THEN RAISE EXCEPTION 'Invalid word'; END IF;
 IF EXISTS(SELECT 1 FROM regexp_split_to_table(p_word,'') AS letter GROUP BY letter HAVING count(*) > (SELECT count(*) FROM unnest(p_grid_letters) AS l WHERE l=letter)) THEN RAISE EXCEPTION 'Word is not formable'; END IF;
 v_grid:=md5(array_to_string(p_grid_letters,'|'));
 INSERT INTO public.longest_word_finds(user_id,match_key,grid_key,word) VALUES(v_user,p_match_key,v_grid,p_word) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS v_inserted=ROW_COUNT;
 RETURN v_inserted=1;
END; $$;
REVOKE ALL ON FUNCTION public.record_longest_word_find(text,text[],text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_longest_word_find(text,text[],text) TO authenticated;

CREATE FUNCTION public.get_longest_word_find_count(p_user_id uuid)
RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 RETURN (SELECT count(*) FROM public.longest_word_finds WHERE user_id=p_user_id);
END; $$;
REVOKE ALL ON FUNCTION public.get_longest_word_find_count(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_longest_word_find_count(uuid) TO authenticated;
COMMENT ON TABLE public.longest_word_finds IS 'Forward-only, deduplicated longest-grid-word achievements; no historical backfill.';