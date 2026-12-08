import type { SupabaseClient } from "@supabase/supabase-js";

export async function openMatchRoom(
  supabase: SupabaseClient,
  router: { push: (href: string) => void },
  reference: { challengeId?: string; tournamentMatchId?: string }
) {
  const { data, error } = await supabase.rpc("get_or_create_match_room", {
    p_challenge_id: reference.challengeId ?? null,
    p_tournament_match_id: reference.tournamentMatchId ?? null,
  });
  if (error) throw error;
  const room = Array.isArray(data) ? data[0] : data;
  if (!room?.room_id) throw new Error("VYPR could not open this match room.");
  router.push("/match-room/" + room.room_id);
  return room;
}
