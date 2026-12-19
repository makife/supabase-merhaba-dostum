import { supabase } from "@/integrations/supabase/client";
import { botLastSeenIso, hashText, isLeaderboardBotId } from "@/utils/botBehavior";

export interface BotSummary {
  id: string;
  username: string;
  avatar_url: string | null;
}

export interface PendingBotInvite {
  botId: string;
  name: string;
  avatar: string | null;
  decision: "accept" | "reject" | "no-response";
  decideAt: number;
}

const INVITE_KEY = "botInvite:";
export const BOT_INVITE_EVENT = "botInviteChanged";
export const BOT_FRIEND_EVENT = "botFriendRequestSent";
export const BOT_MESSAGE_NOTICE = "Bu oyuncu şu anda mesaj kabul etmiyor";

export const fetchBotSummaries = async (ids: string[]): Promise<Map<string, BotSummary>> => {
  const botIds = ids.filter(isLeaderboardBotId);
  if (botIds.length === 0) return new Map();
  const { data } = await (supabase as any).from("leaderboard_bots").select("id, username, avatar_url").in("id", botIds);
  return new Map(((data || []) as BotSummary[]).map((b) => [b.id, b]));
};

/** Hazır oyuncuların ömür boyu toplam puanı; seviyeleri gerçek oyuncularla aynı formülden hesaplanır. */
export const fetchBotTotalScores = async (ids: string[]): Promise<Record<string, number>> => {
  const botIds = [...new Set(ids.filter(isLeaderboardBotId))];
  if (botIds.length === 0) return {};
  const { data, error } = await (supabase as any).rpc("leaderboard_bot_lifetime", { p_ids: botIds });
  if (error || !Array.isArray(data)) return {};
  return Object.fromEntries(data.map((row: any) => [row.id, Number(row.total_score) || 0]));
};

export const fetchRandomBot = async (): Promise<BotSummary | null> => {
  const offset = Math.floor(Math.random() * 225);
  const { data } = await (supabase as any)
    .from("leaderboard_bots")
    .select("id, username, avatar_url")
    .order("id")
    .range(offset, offset);
  return (data?.[0] as BotSummary) || null;
};

/** profiles satırıyla aynı alan adlarını döndürür; hazır oyuncular için sunucudaki hesaplanmış profili okur. */
export const fetchProfileRow = async (id: string): Promise<{ data: any }> => {
  if (!isLeaderboardBotId(id)) {
    const { data } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
    return { data };
  }
  const { data } = await (supabase as any).rpc("get_leaderboard_bot_profile", { p_bot_id: id });
  return { data: data ? { ...data, last_seen: botLastSeenIso(id, Date.now()) } : null };
};

export const resolveBotFriendRequests = async (): Promise<{ resolved: number; pending: number }> => {
  const { data, error } = await (supabase as any).rpc("resolve_bot_friend_requests");
  if (error || !data) return { resolved: 0, pending: 0 };
  return { resolved: Number(data.resolved) || 0, pending: Number(data.pending) || 0 };
};

export const requestBotFriendResolution = () => window.dispatchEvent(new Event(BOT_FRIEND_EVENT));

export const savePendingBotInvite = (roomCode: string, invite: PendingBotInvite) => {
  sessionStorage.setItem(`${INVITE_KEY}${roomCode}`, JSON.stringify(invite));
  window.dispatchEvent(new Event(BOT_INVITE_EVENT));
};

export const readPendingBotInvite = (roomCode: string): PendingBotInvite | null => {
  try {
    const raw = sessionStorage.getItem(`${INVITE_KEY}${roomCode}`);
    const parsed = raw ? (JSON.parse(raw) as PendingBotInvite) : null;
    return parsed?.botId && parsed.name ? parsed : null;
  } catch {
    return null;
  }
};

export const clearPendingBotInvite = (roomCode: string) => {
  sessionStorage.removeItem(`${INVITE_KEY}${roomCode}`);
  window.dispatchEvent(new Event(BOT_INVITE_EVENT));
};

/** GamePage'in rakip kimliğini okuduğu kayıt (anahtar GamePage'deki BOT_REMATCH_META_PREFIX ile aynı). */
export const saveBotMatchIdentity = (roomId: string, invite: PendingBotInvite) => {
  sessionStorage.setItem(
    `botRematchMeta:${roomId}`,
    JSON.stringify({ seed: hashText(invite.botId) % 100000, name: invite.name, avatar: invite.avatar || "" }),
  );
};
