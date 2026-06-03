import { Home, MessageCircle, Plus, User, Bell } from 'lucide-react';
import { useLocation, Link } from 'wouter';
import { cn } from '@/lib/utils';
import { useUnreadCounts } from '@/hooks/useUnreadCounts';

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-0.5 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none shadow-sm">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function BottomNav() {
  const [location] = useLocation();
  const { notifications, messages } = useUnreadCounts();

  const items = [
    { href: '/', icon: Home, label: 'Home', badge: 0 },
    { href: '/chats', icon: MessageCircle, label: 'Chats', badge: messages },
    { href: '/post', icon: null, label: 'Post', badge: 0 },
    { href: '/notifications', icon: Bell, label: 'Alerts', badge: notifications },
    { href: '/profile', icon: User, label: 'Profile', badge: 0 },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-white/90 dark:bg-card/90 backdrop-blur-md border-t border-border bottom-nav-safe md:hidden">
      <div className="flex items-center justify-around px-2 pt-2 pb-1">
        {items.map(({ href, icon: Icon, label, badge }) => {
          if (!Icon) {
            return (
              <Link key={href} href={href}>
                <button
                  data-testid="button-post-product"
                  className="-mt-7 flex items-center justify-center w-14 h-14 rounded-full bg-primary shadow-lg shadow-primary/30 text-white transition-transform active:scale-95"
                >
                  <Plus size={26} strokeWidth={2.5} />
                </button>
              </Link>
            );
          }
          const isActive = location === href || (href !== '/' && location.startsWith(href));
          return (
            <Link key={href} href={href}>
              <button
                data-testid={`nav-${label.toLowerCase()}`}
                className="relative flex flex-col items-center gap-0.5 px-3 py-1 min-w-[48px] transition-all active:scale-95"
              >
                <div className="relative">
                  <Icon
                    size={22}
                    className={cn('transition-colors', isActive ? 'text-primary' : 'text-muted-foreground')}
                    strokeWidth={isActive ? 2.5 : 2}
                  />
                  <Badge count={badge} />
                </div>
                <span className={cn('text-[10px] font-medium transition-colors', isActive ? 'text-primary' : 'text-muted-foreground')}>
                  {label}
                </span>
              </button>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
