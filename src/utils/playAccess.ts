type PlayAccessProfile = {
  game_credits?: number | null;
  bonus_credits?: number | null;
  premium_until?: string | null;
  unlimited_lives_until?: string | null;
};

// Maça girebilmek için: en az 1 oyun hakkı ya da süresi dolmamış sınırsız hak / VIP
export const hasPlayAccess = (p: PlayAccessProfile | null | undefined, now: number = Date.now()): boolean => {
  if (!p) return false;
  const active = (v?: string | null) => !!v && new Date(v).getTime() > now;
  if (active(p.premium_until) || active(p.unlimited_lives_until)) return true;
  return (p.game_credits || 0) + (p.bonus_credits || 0) >= 1;
};
