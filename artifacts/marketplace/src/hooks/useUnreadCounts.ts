import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

interface UnreadCounts {
  notifications: number;
  messages: number;
  total: number;
}

export function useUnreadCounts(): UnreadCounts {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState(0);
  const [messages, setMessages] = useState(0);

  useEffect(() => {
    if (!user) {
      setNotifications(0);
      setMessages(0);
      return;
    }

    const fetchCounts = async () => {
      const [{ count: nCount }, chatsRes] = await Promise.all([
        supabase
          .from('notifications')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .is('read_at', null),
        supabase
          .from('chats')
          .select('buyer_id, seller_id, buyer_unread, seller_unread')
          .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`),
      ]);

      setNotifications(nCount ?? 0);

      if (chatsRes.data) {
        const unreadChats = chatsRes.data.reduce((acc, chat) => {
          const unread = chat.buyer_id === user.id
            ? (chat.buyer_unread ?? 0)
            : (chat.seller_unread ?? 0);
          return acc + (unread > 0 ? 1 : 0);
        }, 0);
        setMessages(unreadChats);
      }
    };

    fetchCounts();

    const notifChannel = supabase
      .channel(`unread-notif:${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        () => fetchCounts(),
      )
      .subscribe();

    const chatChannel = supabase
      .channel(`unread-chats:${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chats', filter: `buyer_id=eq.${user.id}` },
        () => fetchCounts(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chats', filter: `seller_id=eq.${user.id}` },
        () => fetchCounts(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(notifChannel);
      supabase.removeChannel(chatChannel);
    };
  }, [user]);

  return { notifications, messages, total: notifications + messages };
}
