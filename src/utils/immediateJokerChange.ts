// Paint the new letters before starting any asynchronous inventory work.
// Input remains locked until both the visual effect and reservation finish.
export async function immediateJokerChange(actions: {
  apply: () => void;
  persist: () => Promise<boolean>;
  effect: () => Promise<void>;
  rollback: () => void;
  finish: () => void;
  isCurrent: () => boolean;
}) {
  actions.apply();
  const effect = actions.effect();
  let saved = false;
  try {
    saved = await actions.persist();
    if (!saved && actions.isCurrent()) actions.rollback();
    await effect;
    return saved;
  } catch {
    if (actions.isCurrent()) actions.rollback();
    await effect;
    return false;
  } finally {
    if (actions.isCurrent()) actions.finish();
  }
}