import { supabase, type Profile, type Achievement } from '@/lib/supabase';
import { offlineDB } from '@/lib/db';

export type { Achievement };

export interface UserStats {
  listings: number;
  sold: number;
}

export function avatarUrl(profile: Partial<Profile> | null | undefined, size = 80): string {
  const p = profile ?? {};
  if (p.avatar_url) return p.avatar_url;
  const name = encodeURIComponent(p.display_name ?? p.handle ?? 'User');
  return `https://ui-avatars.com/api/?name=${name}&size=${size}&background=f9a8d4&color=9d174d&bold=true&format=svg`;
}

export async function getProfile(id: string): Promise<Profile | null> {
  const cached = await offlineDB.getProfile(id);
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single();
  if (error) return cached ?? null;
  offlineDB.saveProfile(data as Profile);
  return data as Profile;
}

export async function updateProfile(updates: Partial<Profile>): Promise<Profile> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const { data, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)
    .select()
    .single();
  if (error) throw error;
  offlineDB.saveProfile(data as Profile);
  return data as Profile;
}

export async function uploadAvatar(file: Blob): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const path = `avatars/${user.id}/avatar.webp`;
  const { error } = await supabase.storage.from('avatars').upload(path, file, {
    contentType: 'image/webp',
    upsert: true,
  });
  if (error) throw error;
  const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path);
  return `${publicUrl}?t=${Date.now()}`;
}

export async function followUser(targetId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('follows').insert({ follower_id: user.id, following_id: targetId });
}

export async function unfollowUser(targetId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('follows').delete().eq('follower_id', user.id).eq('following_id', targetId);
}

export async function isFollowing(targetId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', user.id)
    .eq('following_id', targetId)
    .maybeSingle();
  return !!data;
}

export async function getFollowers(userId: string): Promise<Profile[]> {
  const { data } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('following_id', userId);
  if (!data?.length) return [];
  const ids = data.map((f: { follower_id: string }) => f.follower_id);
  const { data: profiles } = await supabase.from('profiles').select('*').in('id', ids);
  return (profiles ?? []) as Profile[];
}

export async function getFollowing(userId: string): Promise<Profile[]> {
  const { data } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', userId);
  if (!data?.length) return [];
  const ids = data.map((f: { following_id: string }) => f.following_id);
  const { data: profiles } = await supabase.from('profiles').select('*').in('id', ids);
  return (profiles ?? []) as Profile[];
}

export async function getFollowerCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('following_id', userId);
  return count ?? 0;
}

export async function getFollowingCount(userId: string): Promise<number> {
  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('follower_id', userId);
  return count ?? 0;
}

export async function getBlockedUsers(): Promise<string[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase.from('blocked_users').select('blocked_id').eq('blocker_id', user.id);
  return (data ?? []).map((b: { blocked_id: string }) => b.blocked_id);
}

export async function blockUser(targetId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('blocked_users').insert({ blocker_id: user.id, blocked_id: targetId });
}

export async function unblockUser(targetId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('blocked_users').delete().eq('blocker_id', user.id).eq('blocked_id', targetId);
}

export async function reportUser(targetId: string, productId: string | null, reason: string, details?: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('reports').insert({
    reporter_id: user.id,
    reported_id: targetId,
    product_id: productId,
    reason,
    details: details ?? '',
    kind: 'user',
  });
}

export async function setOnlineStatus(isOnline: boolean): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('profiles').update({
    is_online: isOnline,
    last_seen: new Date().toISOString(),
  }).eq('id', user.id);
}

export async function getStats(userId: string): Promise<UserStats> {
  const [{ count: listings }, { count: sold }] = await Promise.all([
    supabase.from('products').select('*', { count: 'exact', head: true }).eq('seller_id', userId).eq('status', 'active'),
    supabase.from('products').select('*', { count: 'exact', head: true }).eq('seller_id', userId).eq('status', 'sold'),
  ]);
  return { listings: listings ?? 0, sold: sold ?? 0 };
}

export async function getAchievements(userId: string): Promise<Achievement[]> {
  const { data } = await supabase.from('achievements').select('*').eq('user_id', userId).order('earned_at', { ascending: false });
  return (data ?? []) as Achievement[];
}

export async function searchUsers(query: string): Promise<Profile[]> {
  if (!query.trim()) return [];
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .or(`handle.ilike.%${query}%,display_name.ilike.%${query}%`)
    .limit(20);
  return (data ?? []) as Profile[];
}

export async function requestVerification(): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('seller_verification').upsert({
    user_id: user.id,
    status: 'pending',
  }, { onConflict: 'user_id' });
}

export async function uploadKYCDocument(file: Blob, kind: 'id-front' | 'id-back' | 'selfie'): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  const path = `kyc-documents/${user.id}/${kind}.webp`;
  const { error } = await supabase.storage.from('kyc-documents').upload(path, file, {
    contentType: 'image/webp',
    upsert: true,
  });
  if (error) throw error;
  const { data: { publicUrl } } = supabase.storage.from('kyc-documents').getPublicUrl(path);
  return publicUrl;
}

export async function submitKYC(payload: {
  idType: string;
  fullName: string;
  dateOfBirth: string;
  address: string;
  idFrontUrl: string;
  idBackUrl: string;
  selfieUrl: string;
}): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  await supabase.from('seller_verification').upsert({
    user_id: user.id,
    id_type: payload.idType,
    full_name: payload.fullName,
    date_of_birth: payload.dateOfBirth,
    address: payload.address,
    id_document_url: payload.idFrontUrl,
    id_back_url: payload.idBackUrl,
    kyc_selfie_url: payload.selfieUrl,
    status: 'pending',
  }, { onConflict: 'user_id' });
}
