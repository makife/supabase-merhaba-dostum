import { supabase } from "@/integrations/supabase/client";

const LETTER_POOL = [
  "A", "A", "E", "E", "İ", "İ", "I", "O", "U", "L", "L", "N", "R", "K", "M",
  "T", "S", "D", "Y", "B", "C", "Ç", "F", "G", "Ğ", "H", "P", "Ş", "V", "Z",
];

const generateRoomCode = () => {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let result = "";
  for (let i = 0; i < 6; i++) result += chars.charAt(Math.floor(Math.random() * chars.length));
  return result;
};

/**
 * Davet için özel oda: bekleyen (waiting) bir odan varsa onu kullanır, yoksa yenisini açar;
 * böylece art arda davetlerde sahipsiz odalar birikmez.
 */
export const getOrCreateInviteRoom = async (userId: string): Promise<{ roomId: string; roomCode: string }> => {
  const { data: existingRoom } = await supabase
    .from("game_rooms")
    .select("id, room_code")
    .eq("host_id", userId)
    .eq("status", "waiting")
    .eq("game_mode", "private-room")
    .gte("created_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingRoom?.room_code) return { roomId: existingRoom.id, roomCode: existingRoom.room_code };

  const roomId = crypto.randomUUID();
  const roomCode = generateRoomCode();
  localStorage.setItem(`room_${roomCode}`, roomId);
  localStorage.setItem(`room_type_${roomCode}`, "timed");

  const grid: string[] = [];
  for (let i = 0; i < 16; i++) grid.push(LETTER_POOL[Math.floor(Math.random() * LETTER_POOL.length)]);

  const { error: roomError } = await supabase.from("game_rooms").insert({
    id: roomId,
    room_code: roomCode,
    host_id: userId,
    game_mode: "private-room",
    game_type_new: "timed",
    status: "waiting",
    max_players: 2,
    time_limit: 120,
    max_score: 0,
    current_grid: grid,
  });
  if (roomError) throw roomError;

  await supabase.from("game_participants").insert({ room_id: roomId, user_id: userId });
  return { roomId, roomCode };
};
