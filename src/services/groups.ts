import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Group, GroupMember } from '../types';
import { generateReadableInviteCode, sha256 } from '../utils/crypto';

export interface CreateGroupResponse {
  groupId?: string;
  error?: string;
}

export interface JoinGroupResponse {
  groupId?: string;
  error?: string;
}

export interface InviteCodeResult {
  code?: string;
  expiresAt?: string;
  maxUses?: number;
  error?: string;
}

/**
 * Création d'un nouveau groupe avec le créateur comme propriétaire via RPC sécurisée
 */
export async function createGroup(
  name: string,
  ownerNickname: string,
  timezone: string = 'Europe/Paris'
): Promise<CreateGroupResponse> {
  if (!isSupabaseConfigured()) {
    return { error: 'Supabase n’est pas configuré.' };
  }

  const { data, error } = await supabase.rpc('create_group_with_owner', {
    p_name: name.trim(),
    p_owner_nickname: ownerNickname.trim(),
    p_timezone: timezone
  });

  if (error) {
    return { error: error.message };
  }

  return { groupId: data as string };
}

/**
 * Rejoindre un groupe avec un code d'invitation via la RPC sécurisée (avec FOR UPDATE)
 */
export async function joinGroupWithCode(
  inviteCode: string,
  nickname: string
): Promise<JoinGroupResponse> {
  if (!isSupabaseConfigured()) {
    return { error: 'Supabase n’est pas configuré.' };
  }

  const { data, error } = await supabase.rpc('join_group_with_code', {
    p_invite_code: inviteCode.trim().toUpperCase(),
    p_nickname: nickname.trim()
  });

  if (error) {
    return { error: error.message };
  }

  return { groupId: data as string };
}

export interface UserGroupMembership {
  group: Group;
  membership: GroupMember;
}

/**
 * Récupère toutes les tables actives dont l'utilisateur est membre
 */
export async function getUserMemberships(userId: string): Promise<UserGroupMembership[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const { data: memberRows, error: memberError } = await supabase
    .from('group_members')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('joined_at', { ascending: false });

  if (memberError || !memberRows || memberRows.length === 0) {
    return [];
  }

  const groupIds = memberRows.map((m) => m.group_id);
  const { data: groupRows, error: groupError } = await supabase
    .from('groups')
    .select('*')
    .in('id', groupIds);

  if (groupError || !groupRows) {
    return [];
  }

  const groupMap = new Map(groupRows.map((g) => [g.id, g]));
  const result: UserGroupMembership[] = [];

  for (const m of memberRows) {
    const g = groupMap.get(m.group_id);
    if (!g) continue;
    result.push({
      group: {
        id: g.id,
        name: g.name,
        ownerUserId: g.owner_user_id,
        timezone: g.timezone,
        createdAt: g.created_at
      },
      membership: {
        groupId: m.group_id,
        userId: m.user_id,
        nickname: m.nickname,
        role: m.role as 'owner' | 'member',
        status: m.status as 'active' | 'archived',
        joinedAt: m.joined_at,
        archivedAt: m.archived_at
      }
    });
  }

  return result;
}

/**
 * Récupère le groupe et l'adhésion principale d'un utilisateur
 */
export async function getUserMembership(
  userId: string
): Promise<{ group: Group | null; membership: GroupMember | null; error?: string }> {
  const all = await getUserMemberships(userId);
  if (all.length === 0) {
    return { group: null, membership: null };
  }
  return all[0];
}

/**
 * Récupère la liste de tous les membres d'un groupe
 */
export async function getGroupMembers(groupId: string): Promise<GroupMember[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const { data, error } = await supabase
    .from('group_members')
    .select('*')
    .eq('group_id', groupId)
    .order('joined_at', { ascending: true });

  if (error || !data) {
    return [];
  }

  return data.map((m) => ({
    groupId: m.group_id,
    userId: m.user_id,
    nickname: m.nickname,
    role: m.role as 'owner' | 'member',
    status: m.status as 'active' | 'archived',
    joinedAt: m.joined_at,
    archivedAt: m.archived_at
  }));
}

/**
 * Génère un code d'invitation sécurisé pour le groupe (réservé au propriétaire)
 * Stocke le hash SHA-256 en base et retourne le code lisible à transmettre.
 */
export async function createInviteCode(
  groupId: string,
  userId: string,
  maxUses: number = 10,
  expiresInDays: number = 7
): Promise<InviteCodeResult> {
  if (!isSupabaseConfigured()) {
    return { error: 'Supabase n’est pas configuré.' };
  }

  const readableCode = generateReadableInviteCode();
  const tokenHash = await sha256(readableCode);

  const expiresDate = new Date();
  expiresDate.setDate(expiresDate.getDate() + expiresInDays);
  const expiresAt = expiresDate.toISOString();

  const { error } = await supabase.from('group_invitations').insert({
    group_id: groupId,
    token_hash: tokenHash,
    created_by: userId,
    expires_at: expiresAt,
    max_uses: maxUses,
    uses_count: 0
  });

  if (error) {
    return { error: error.message };
  }

  return {
    code: readableCode,
    expiresAt,
    maxUses
  };
}

/**
 * Archive un membre du groupe (réservé au propriétaire) via RPC sécurisée
 */
export async function archiveMember(
  groupId: string,
  targetUserId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase n’est pas configuré.' };
  }

  const { error } = await supabase.rpc('archive_group_member', {
    p_group_id: groupId,
    p_target_user_id: targetUserId
  });

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

export interface GroupInvitationItem {
  id: string;
  groupId: string;
  expiresAt: string;
  maxUses: number;
  usesCount: number;
  revokedAt: string | null;
  createdAt: string;
  isExpired: boolean;
  isRevoked: boolean;
  isExhausted: boolean;
}

/**
 * Récupère les invitations d'un groupe (pour le propriétaire)
 */
export async function getGroupInvitations(groupId: string): Promise<GroupInvitationItem[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const { data, error } = await supabase
    .from('group_invitations')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  const now = new Date();
  return data.map((d) => ({
    id: d.id,
    groupId: d.group_id,
    expiresAt: d.expires_at,
    maxUses: d.max_uses,
    usesCount: d.uses_count,
    revokedAt: d.revoked_at,
    createdAt: d.created_at,
    isExpired: new Date(d.expires_at) < now,
    isRevoked: Boolean(d.revoked_at),
    isExhausted: d.uses_count >= d.max_uses
  }));
}

/**
 * Révoque une invitation active (réservé au propriétaire)
 */
export async function revokeInviteCode(invitationId: string): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: true };
  }

  const { error } = await supabase
    .from('group_invitations')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', invitationId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

/**
 * Met à jour les paramètres de la table (nom, fuseau horaire)
 */
export async function updateGroupSettings(
  groupId: string,
  name: string,
  timezone: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: true };
  }

  const { error } = await supabase
    .from('groups')
    .update({
      name: name.trim(),
      timezone: timezone.trim()
    })
    .eq('id', groupId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

/**
 * Met à jour le pseudo d'un joueur dans le groupe
 */
export async function updateMemberNickname(
  groupId: string,
  userId: string,
  nickname: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: true };
  }

  const { error } = await supabase
    .from('group_members')
    .update({ nickname: nickname.trim() })
    .eq('group_id', groupId)
    .eq('user_id', userId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}
