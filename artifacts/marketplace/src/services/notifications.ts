import { supabase, type Notification } from '@/lib/supabase';
import { offlineDB } from '@/lib/db';

export async function getNotifications(): Promise<Notification[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return offlineDB.getNotifications();

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) return offlineDB.getNotifications();
  const notifications = data as Notification[];
  offlineDB.saveNotifications(notifications);
  return notifications;
}

export async function markNotificationRead(id: string): Promise<void> {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
}

export async function markAllNotificationsRead(): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .is('read_at', null);
}

export async function getUnreadCount(): Promise<number> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 0;
  const { count } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .is('read_at', null);
  return count ?? 0;
}

export async function createNotification(
  userId: string,
  kind: string,
  title: string,
  body: string,
  link?: string
): Promise<void> {
  await supabase.from('notifications').insert({ user_id: userId, kind, title, body, link });
}

export function subscribeToNotifications(userId: string, onNotification: (n: Notification) => void) {
  const channel = supabase
    .channel(`notifications:${userId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      (payload) => onNotification(payload.new as Notification),
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}
