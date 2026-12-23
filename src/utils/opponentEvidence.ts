import { supabase } from "@/integrations/supabase/client";
import type { OpponentEvidence } from "./opponentDisconnect";

/** Rakibin durumunu veritabanından okur; herhangi bir okuma başarısızsa null döner. */
export async function fetchOpponentEvidence(roomId: string, opponentId: string): Promise<OpponentEvidence | null> {
  try {
    const [room, participant, activity, serverTime] = await Promise.all([
      supabase.from("game_rooms").select("status").eq("id", roomId).maybeSingle(),
      supabase.from("game_participants").select("id").eq("room_id", roomId).eq("user_id", opponentId).limit(1),
      supabase
        .from("player_activities")
        .select("last_action_time")
        .eq("match_id", roomId)
        .eq("player_id", opponentId)
        .maybeSingle(),
      supabase.rpc("get_server_time"),
    ]);
    if (room.error || participant.error || activity.error || serverTime.error || !serverTime.data) return null;
    const serverNowMs = new Date(serverTime.data as string).getTime();
    if (!Number.isFinite(serverNowMs)) return null;
    const last = activity.data?.last_action_time;
    return {
      roomStatus: room.data?.status ?? null,
      participantPresent: (participant.data?.length ?? 0) > 0,
      lastHeartbeatMs: last ? new Date(last).getTime() : null,
      serverNowMs,
    };
  } catch {
    return null;
  }
}
