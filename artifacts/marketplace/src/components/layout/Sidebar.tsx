import { Home, MessageCircle, Plus, User, Search, ShoppingBag, Bell } from 'lucide-react';
import { useLocation, Link } from 'wouter';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';

const items = [
  { href: '/', icon: Home, label: 'Home' },
  { href: '/search', icon: Search, label: 'Search' },
  { href: '/notifications', icon: Bell, label: 'Notifications' },
  { href: '/chats', icon: MessageCircle, label: 'Messages' },
  { href: '/post', icon: Plus, label: 'Post Product', isPost: true },
  { href: '/profile', icon: User, label: 'Profile' },
];

export function Sidebar() {
  const [location] = useLocation();
  const { profile } = useAuth();

  return (
    <aside className="hidden md:flex fixed left-0 top-0 bottom-0 z-40 w-64 flex-col bg-sidebar border-r border-sidebar-border shadow-sm">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-6">
        <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-md shadow-primary/30">
          <ShoppingBag size={20} className="text-white" strokeWidth={2.5} />
        </div>
        <span className="text-xl font-bold text-foreground font-['Poppins']">Marketplace</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 space-y-1">
        {items.map(({ href, icon: Icon, label, isPost }) => {
          const isActive = location === href || (href !== '/' && location.startsWith(href));
          if (isPost) {
            return (
              <Link key={href} href={href}>
                <button data-testid="sidebar-post" className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-primary text-white font-semibold mt-3 mb-1 shadow-md shadow-primary/20 transition-all hover:opacity-90 active:scale-[0.98]">
                  <Icon size={20} strokeWidth={2.5} />
                  {label}
                </button>
              </Link>
            );
          }
          return (
            <Link key={href} href={href}>
              <button
                data-testid={`sidebar-${label.toLowerCase().replace(' ', '-')}`}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all hover:bg-secondary active:scale-[0.98]',
                  isActive ? 'bg-secondary text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                {label}
              </button>
            </Link>
          );
        })}
      </nav>

      {/* Profile preview */}
      {profile && (
        <div className="px-3 pb-5">
          <Link href="/profile">
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-secondary cursor-pointer transition-all">
              <img
                src={profile.avatar_url ?? `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.display_name ?? profile.handle)}&background=f9a8d4&color=be185d`}
                alt={profile.handle}
                className="w-9 h-9 rounded-full object-cover ring-2 ring-primary/20"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{profile.display_name ?? profile.handle}</p>
                <p className="text-xs text-muted-foreground truncate">@{profile.handle}</p>
              </div>
            </div>
          </Link>
        </div>
      )}
    </aside>
  );
}
