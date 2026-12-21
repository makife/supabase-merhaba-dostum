export const GLOBAL_CHAT_HISTORY_MS = 60 * 60 * 1000;
export const GLOBAL_CHAT_MESSAGE_LIMIT = 100;

export function globalChatCutoff(now: number): string {
  return new Date(now - GLOBAL_CHAT_HISTORY_MS).toISOString();
}

// Apply the same rolling window to fetched, realtime and optimistic messages.
export function visibleGlobalChatMessages<T extends { id: string; created_at: string }>(
  messages: T[], now: number,
): T[] {
  const visible = messages
    .filter((message) => Date.parse(message.created_at) >= now - GLOBAL_CHAT_HISTORY_MS)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
    .slice(-GLOBAL_CHAT_MESSAGE_LIMIT);
  return visible.length === messages.length && visible.every((message, index) => message === messages[index])
    ? messages : visible;
}

/** Sunucunun hazır oyuncu adına yazdığı satırlarda yazar kimliği bot_id alanındadır; ekran tek alan okur. */
export function withChatAuthor<T extends { user_id?: string | null; bot_id?: string | null }>(message: T): T {
  return message.user_id || !message.bot_id ? message : { ...message, user_id: message.bot_id };
}
