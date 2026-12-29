import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const longestWordFindCountKey = (userId: string | null) => ['longest-word-find-count', userId] as const;

export function useLongestWordFindCount(userId: string | null) {
  return useQuery({
    queryKey: longestWordFindCountKey(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_longest_word_find_count', { p_user_id: userId! });
      if (error) throw error;
      return Number(data ?? 0);
    },
  });
}