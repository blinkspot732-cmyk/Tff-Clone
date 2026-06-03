import { useState, useEffect } from 'react';
import { Bell, MessageCircle, Heart, UserPlus, ShoppingBag, Star, Tag, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useLocation } from 'wouter';
import { Layout } from '@/components/layout/Layout';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { getNotifications, markNotificationRead, markAllNotificationsRead } from '@/services/notifications';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToNotifications } from '@/services/notifications';
import type { Notification } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';

const ICONS: Record<string, { icon: React.ComponentType<{size?: number; className?: string}>, color: string }> = {
  message: { icon: MessageCircle, color: 'text-blue-500 bg-blue-50 dark:bg-blue-950' },
  like: { icon: Heart, color: 'text-pink-500 bg-pink-50 dark:bg-pink-950' },
  follow: { icon: UserPlus, color: 'text-purple-500 bg-purple-50 dark:bg-purple-950' },
  sale: { icon: ShoppingBag, color: 'text-green-500 bg-green-50 dark:bg-green-950' },
  review: { icon: Star, color: 'text-amber-500 bg-amber-50 dark:bg-amber-950' },
  offer: { icon: Tag, color: 'text-orange-500 bg-orange-50 dark:bg-orange-950' },
  verified: { icon: CheckCircle2, color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950' },
  default: { icon: Bell, color: 'text-primary bg-secondary' },
};

export default function NotificationsPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getNotifications().then(d => { setNotifications(d); setLoading(false); });
    if (!user) return;
    const unsub = subscribeToNotifications(user.id, n => setNotifications(prev => [n, ...prev]));
    return () => { unsub(); };
  }, [user]);

  const handleClick = async (n: Notification) => {
    const isUnread = !n.read_at;
    if (isUnread) {
      await markNotificationRead(n.id);
      setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x));
    }
    if (n.link) setLocation(n.link);
  };

  const handleMarkAll = async () => {
    await markAllNotificationsRead();
    setNotifications(prev => prev.map(n => ({ ...n, read_at: new Date().toISOString() })));
  };

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation('/')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center md:hidden">
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-base font-bold text-foreground">Notifications</h1>
        </div>
        {notifications.some(n => !n.read_at) && (
          <button onClick={handleMarkAll} className="text-xs font-semibold text-primary hover:opacity-80">Mark all read</button>
        )}
      </div>

      {loading ? <SkeletonList count={6} /> : notifications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
            <Bell size={28} className="text-muted-foreground" />
          </div>
          <p className="font-semibold text-foreground">No notifications yet</p>
          <p className="text-sm text-muted-foreground mt-1">We'll notify you about activity on your account</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {notifications.map(n => {
            const isUnread = !n.read_at;
            const { icon: Icon, color } = ICONS[n.kind] ?? ICONS.default;
            return (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                data-testid={`notification-${n.id}`}
                className={cn(
                  'w-full flex items-start gap-3 px-4 py-4 text-left hover:bg-secondary/40 transition-colors',
                  isUnread && 'bg-primary/5',
                )}
              >
                <div className={cn('w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0', color)}>
                  <Icon size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  {n.title && <p className="text-sm font-semibold text-foreground">{n.title}</p>}
                  {n.body && <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>}
                  <p className="text-xs text-muted-foreground mt-1">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                  </p>
                </div>
                {isUnread && <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 mt-1.5" />}
              </button>
            );
          })}
        </div>
      )}
    </Layout>
  );
}
