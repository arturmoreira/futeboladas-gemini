"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const createGroupSchema = z
  .object({
    name: z.string().trim().min(2, "O nome do grupo deve ter pelo menos 2 caracteres.").max(80),
    description: z.string().trim().max(240).optional().default(""),
    defaultLocation: z.string().trim().max(120).optional().default(""),
    defaultMinPlayers: z.coerce.number().int().min(2).max(40).default(14),
    defaultMaxPlayers: z.coerce.number().int().min(2).max(40).default(18),
  })
  .refine((d) => d.defaultMaxPlayers >= d.defaultMinPlayers, {
    message: "O máximo de jogadores tem de ser maior ou igual ao mínimo.",
  });

export async function createGroupAction(input: {
  name: string;
  description?: string;
  defaultLocation?: string;
  defaultMinPlayers?: number;
  defaultMaxPlayers?: number;
}) {
  const parsed = createGroupSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Dados inválidos." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Precisas de iniciar sessão." };

  const { data, error } = await supabase
    .from("groups")
    .insert({
      name: parsed.data.name,
      description: parsed.data.description || null,
      default_location: parsed.data.defaultLocation || null,
      default_min_players: parsed.data.defaultMinPlayers,
      default_max_players: parsed.data.defaultMaxPlayers,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: error?.message || "Não foi possível criar o grupo." };
  }

  revalidatePath("/");
  return { groupId: data.id };
}

export async function joinGroupAction(inviteCode: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Inicia sessão primeiro." };

  const { data: groupId, error } = await supabase.rpc("join_group_by_invite", {
    p_invite_code: inviteCode.trim(),
  });

  if (error || !groupId) {
    return { error: error?.message || "Código de convite inválido." };
  }

  revalidatePath("/");
  revalidatePath(`/groups/${groupId}`);
  return { groupId: groupId as string };
}

const updateMemberSchema = z.object({
  groupId: z.string().uuid(),
  memberId: z.string().uuid(),
  isGkOnly: z.boolean(),
  role: z.enum(["admin", "member"]),
  nickname: z.string().trim().max(50).optional().default(""),
  skillRating: z.coerce.number().min(1).max(10),
  adminNotes: z.string().trim().max(300).optional().default(""),
});

export async function updateMemberAdminAction(input: z.infer<typeof updateMemberSchema>) {
  const parsed = updateMemberSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Dados inválidos." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Autenticação necessária." };

  // Verifica se está a tentar despromover o último admin do grupo
  if (parsed.data.role === "member") {
    const { data: admins } = await supabase
      .from("group_members")
      .select("id")
      .eq("group_id", parsed.data.groupId)
      .eq("role", "admin");

    if (admins && admins.length === 1 && admins[0].id === parsed.data.memberId) {
      return { error: "O grupo precisa de ter pelo menos um administrador." };
    }
  }

  const { error: memberError } = await supabase
    .from("group_members")
    .update({
      is_gk_only: parsed.data.isGkOnly,
      role: parsed.data.role,
      nickname: parsed.data.nickname || null,
    })
    .eq("id", parsed.data.memberId)
    .eq("group_id", parsed.data.groupId);

  if (memberError) {
    return { error: memberError.message };
  }

  const roundedRating = Math.round(parsed.data.skillRating * 2) / 2;
  const { error: ratingError } = await supabase.from("member_ratings").upsert(
    {
      group_member_id: parsed.data.memberId,
      group_id: parsed.data.groupId,
      skill_rating: roundedRating,
      admin_notes: parsed.data.adminNotes || null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "group_member_id" }
  );

  if (ratingError) {
    return { error: ratingError.message };
  }

  revalidatePath(`/groups/${parsed.data.groupId}`);
  return { ok: true };
}

export async function removeMemberAction(groupId: string, memberId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Autenticação necessária." };

  const { data: admins } = await supabase
    .from("group_members")
    .select("id")
    .eq("group_id", groupId)
    .eq("role", "admin");

  if (admins && admins.length === 1 && admins[0].id === memberId) {
    return { error: "Não podes remover o único administrador do grupo." };
  }

  const { error } = await supabase
    .from("group_members")
    .delete()
    .eq("id", memberId)
    .eq("group_id", groupId);

  if (error) return { error: error.message };

  revalidatePath(`/groups/${groupId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function updateProfileNameAction(displayName: string) {
  const trimmed = displayName.trim();
  if (trimmed.length < 2 || trimmed.length > 60) {
    return { error: "O nome deve ter entre 2 e 60 caracteres." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Autenticação necessária." };

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: trimmed })
    .eq("id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/settings");
  return { ok: true };
}
