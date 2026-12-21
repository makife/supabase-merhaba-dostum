DO $migration$
DECLARE
  definition text;
BEGIN
  SELECT pg_get_functiondef('public.check_and_award_badges_simple(uuid)'::regprocedure) INTO definition;
  IF position('IF badge_record.name = ''Milyoner'' THEN' IN definition) = 0 THEN
    RAISE EXCEPTION 'Expected existing millionaire reward branch not found';
  END IF;
  definition := replace(definition,
    'IF badge_record.name = ''Milyoner'' THEN',
    'IF badge_record.condition_type = ''total_score'' AND badge_record.condition_value IN (1000000, 2000000) THEN');
  definition := replace(definition,
    '''1 milyon puana ulaşmanın şerefine sana 2 gün premium üyelik hediye ediyoruz. Tadını çıkar!''',
    '(badge_record.condition_value / 1000000)::text || '' milyon puana ulaşmanın şerefine sana 2 gün premium üyelik hediye ediyoruz. Tadını çıkar!''');
  EXECUTE definition;
END;
$migration$;