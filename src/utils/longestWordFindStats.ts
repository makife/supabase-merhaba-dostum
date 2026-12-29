export type LongestWordFindPayload = {
  p_match_key: string;
  p_grid_letters: string[];
  p_word: string;
};

// Retrying a lost response is safe: the server deduplicates player/match/grid.
export async function persistLongestWordFind(
  payload: LongestWordFindPayload,
  save: (payload: LongestWordFindPayload) => PromiseLike<{ error: unknown }>,
) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await save(payload);
      if (!result.error) return;
      lastError = result.error;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}