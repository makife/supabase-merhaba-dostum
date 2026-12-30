REVOKE ALL ON TABLE public.longest_word_finds FROM anon,authenticated;
GRANT SELECT,INSERT ON TABLE public.longest_word_finds TO authenticated;
REVOKE ALL ON TABLE public.longest_word_find_totals FROM anon,authenticated;
GRANT SELECT ON TABLE public.longest_word_find_totals TO authenticated;