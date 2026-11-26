export type GroupRole = "admin" | "member";
export type MatchStatus = "scheduled" | "teams_generated" | "completed" | "cancelled";
export type ParticipantStatus = "confirmed" | "waitlist" | "declined";
export type TeamSide = "A" | "B";

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  invite_code: string;
  default_min_players: number;
  default_max_players: number;
  default_location: string | null;
  created_by: string;
  created_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  role: GroupRole;
  nickname: string | null;
  is_gk_only: boolean;
  joined_at: string;
  profile?: Pick<Profile, "id" | "display_name" | "avatar_url">;
}

/** Dados sensíveis: carregados e enviados APENAS para administradores do grupo */
export interface AdminMemberRating {
  group_member_id: string;
  group_id: string;
  skill_rating: number;
  admin_notes: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface Match {
  id: string;
  group_id: string;
  title: string;
  location: string | null;
  match_at: string;
  min_players: number;
  max_players: number;
  confirmations_open_at: string;
  confirmations_close_at: string;
  status: MatchStatus;
  team_a_name: string;
  team_b_name: string;
  score_a: number | null;
  score_b: number | null;
  teams_generated_at: string | null;
  created_by: string;
  created_at: string;
}

export interface MatchParticipant {
  id: string;
  match_id: string;
  user_id: string | null;
  guest_name: string | null;
  guest_is_gk_only: boolean;
  added_by: string;
  status: ParticipantStatus;
  waitlist_position: number | null;
  team: TeamSide | null;
  registered_at: string;
  display_name: string;
  is_gk_only: boolean;
  is_guest: boolean;
  avatar_url?: string | null;
}

export interface PlayerStats {
  user_id: string;
  display_name: string;
  is_gk_only: boolean;
  matches_played: number;
  wins: number;
  draws: number;
  losses: number;
  win_rate: number;
}
