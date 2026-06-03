import { useEffect, useState, useCallback } from 'react';
import { X, Bell, Package, MessageCircle, ShoppingBag, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLocation } from 'wouter';
import { cn } from '@/lib/utils';

interface NotificationPayload {
  id: string;
  title: string;
  body: string;
  type: string;
  data?: Record<string, string>;
}

const TYPE_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  order_status: Package,
  new_message: MessageCircle,
  new_order: ShoppingBag,
  suspension: AlertTriangle,
  default: Bell,
};

const TYPE_COLORS: Record<string, string> = {
  order_status: 'bg-blue-500',
  new_message: 'bg-primary',
  new_order: 'bg-emerald-500',
  suspension: 'bg-red-500',
  default: 'bg-gray-700',
};

export function PushNotificationBanner() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [queue, setQueue] = useState<NotificationPayload[]>([]);
  const [current, setCurrent] = useState<NotificationPayload | null>(null);
  const [visible, setVisible] = useState(false);
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    setVisible(false);
    if (timer) clearTimeout(timer);
    setTimeout(() => {
      setCurrent(null);
      setQueue(q => {
        if (q.length > 0) {
          const [next, ...rest] = q;
          setTimeout(() => showNotification(next), 300);
          return rest;
        }
        return q;
      });
    }, 400);
  }, [timer]);

  const showNotification = useCallback((n: NotificationPayload) => {
    setCurrent(n);
    setVisible(true);
    const t = setTimeout(dismiss, 5000);
    setTimer(t);
  }, [dismiss]);

  const push = useCallback((n: NotificationPayload) => {
    setQueue(q => {
      if (q.length === 0 && !current) {
        showNotification(n);
        return [];
      }
      return [...q, n];
    });
  }, [current, showNotification]);

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const row = payload.new as NotificationPayload;
          push({ id: row.id, title: row.title, body: row.body, type: row.type, data: row.data });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user, push]);

  const handleTap = () => {
    if (!current) return;
    const d = current.data ?? {};
    if (d.order_id) setLocation('/orders');
    else if (d.chat_id) setLocation(`/chats/${d.chat_id}`);
    else if (d.product_id) setLocation(`/product/${d.product_id}`);
    else if (current.type === 'suspension') setLocation('/appeals');
    dismiss();
  };

  if (!current) return null;

  const Icon = TYPE_ICONS[current.type] ?? TYPE_ICONS.default;
  const color = TYPE_COLORS[current.type] ?? TYPE_COLORS.default;

  return (
    <div
      className={cn(
        'fixed top-0 left-0 right-0 z-[9999] px-3 pt-3 transition-all duration-400 ease-out',
        visible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0',
      )}
      style={{ maxWidth: 480, margin: '0 auto' }}
    >
      <div
        onClick={handleTap}
        className="w-full bg-white dark:bg-card border border-border rounded-2xl shadow-2xl shadow-black/20 flex items-start gap-3 p-3.5 cursor-pointer"
      >
        <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0', color)}>
          <Icon size={18} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-foreground leading-tight truncate">{current.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{current.body}</p>
        </div>
        <button
          onClick={e => { e.stopPropagation(); dismiss(); }}
          className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center flex-shrink-0 mt-0.5"
        >
          <X size={12} className="text-muted-foreground" />
        </button>
      </div>
      <div className="h-1 mx-4 mt-1 rounded-full bg-border overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all', color)}
          style={{ width: visible ? '0%' : '100%', transition: visible ? 'width 5s linear' : 'none' }}
        />
      </div>
    </div>
  );
}
