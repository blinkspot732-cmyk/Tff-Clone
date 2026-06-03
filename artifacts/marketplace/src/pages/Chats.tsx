import { useState, useEffect } from 'react';
import { MessageCircle, Search, ArrowLeft, Trash2, MoreVertical, X } from 'lucide-react';
import { useLocation, Link } from 'wouter';
import { Layout } from '@/components/layout/Layout';
import { SkeletonList } from '@/components/ui/SkeletonCard';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { getChats, deleteChat, deleteAllChats } from '@/services/messages';
import { avatarUrl } from '@/services/users';
import { useAuth } from '@/contexts/AuthContext';
import type { Chat } from '@/lib/supabase';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export default function ChatsPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [swipedChat, setSwipedChat] = useState<string | null>(null);

  useEffect(() => {
    if (!user) { setLocation('/login'); return; }
    getChats().then(d => { setChats(d); setLoading(false); });
  }, [user]);

  const filtered = chats.filter(c => {
    const partner = c.buyer_id === user?.id ? c.seller : c.buyer;
    return !search || (partner?.handle?.toLowerCase().includes(search.toLowerCase()) || partner?.display_name?.toLowerCase().includes(search.toLowerCase()));
  });

  const handleDeleteChat = async (chatId: string) => {
    try {
      await deleteChat(chatId);
      setChats(prev => prev.filter(c => c.id !== chatId));
      setSwipedChat(null);
      toast.success('Conversation deleted');
    } catch {
      toast.error('Could not delete conversation');
    }
  };

  const handleDeleteAll = async () => {
    setDeletingAll(true);
    try {
      await deleteAllChats();
      setChats([]);
      setConfirmDeleteAll(false);
      setShowMenu(false);
      toast.success('All conversations deleted');
    } catch {
      toast.error('Could not delete conversations');
    } finally {
      setDeletingAll(false);
    }
  };

  if (!user) return null;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 space-y-3">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation('/')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center md:hidden">
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-base font-bold text-foreground flex-1">Messages</h1>
          {chats.length > 0 && (
            <button onClick={() => setShowMenu(true)} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
              <MoreVertical size={16} />
            </button>
          )}
        </div>
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
          />
        </div>
      </div>

      {loading ? <SkeletonList count={6} /> : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
            <MessageCircle size={28} className="text-muted-foreground" />
          </div>
          <p className="font-semibold text-foreground">{search ? 'No conversations found' : 'No messages yet'}</p>
          <p className="text-sm text-muted-foreground mt-1">Start a conversation by messaging a seller</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {filtered.map(chat => {
            const partner = chat.buyer_id === user.id ? chat.seller : chat.buyer;
            const unread = chat.buyer_id === user.id ? (chat.buyer_unread ?? 0) : (chat.seller_unread ?? 0);
            if (!partner) return null;
            const swiped = swipedChat === chat.id;
            return (
              <div key={chat.id} className="relative overflow-hidden">
                {/* Delete action behind swipe */}
                <div className={cn('absolute right-0 top-0 bottom-0 flex items-center bg-red-500 transition-all duration-200', swiped ? 'w-20' : 'w-0')}>
                  <button onClick={() => handleDeleteChat(chat.id)} className="w-20 flex flex-col items-center justify-center h-full text-white">
                    <Trash2 size={18} />
                    <span className="text-[10px] mt-1">Delete</span>
                  </button>
                </div>

                <div
                  className={cn('flex items-center gap-3 px-4 py-4 hover:bg-secondary/40 transition-all cursor-pointer bg-background dark:bg-background', swiped && '-translate-x-20')}
                  style={{ transition: 'transform 0.2s ease' }}
                  onClick={() => { if (swiped) { setSwipedChat(null); return; } setLocation(`/chats/${chat.id}`); }}
                  onContextMenu={e => { e.preventDefault(); setSwipedChat(swiped ? null : chat.id); }}
                >
                  <div className="relative flex-shrink-0">
                    <img
                      src={avatarUrl(partner, 48)}
                      alt={partner.display_name ?? partner.handle}
                      className="w-12 h-12 rounded-full object-cover"
                    />
                    {partner.is_online && <div className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-background" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className={cn('text-sm truncate', unread > 0 ? 'font-bold text-foreground' : 'font-medium text-foreground')}>
                        {partner.display_name ?? partner.handle}
                      </span>
                      {partner.verified && <VerifiedBadge size="sm" />}
                    </div>
                    <p className={cn('text-xs truncate', unread > 0 ? 'text-foreground font-medium' : 'text-muted-foreground')}>
                      {chat.last_message || 'No messages yet'}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                    <span className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(chat.last_message_at), { addSuffix: false })}
                    </span>
                    {unread > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Options bottom sheet */}
      {showMenu && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end" onClick={() => setShowMenu(false)}>
          <div className="bg-white dark:bg-card rounded-t-3xl w-full p-5 space-y-2" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-foreground">Conversation Options</h3>
              <button onClick={() => setShowMenu(false)} className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center"><X size={16} /></button>
            </div>
            <button
              onClick={() => { setShowMenu(false); setConfirmDeleteAll(true); }}
              className="w-full flex items-center gap-3 px-4 py-4 rounded-2xl border-2 border-red-100 bg-red-50 dark:bg-red-950 dark:border-red-900 text-red-600"
            >
              <Trash2 size={18} />
              <div className="text-left">
                <p className="font-semibold text-sm">Delete All Conversations</p>
                <p className="text-xs opacity-70">This will delete all your messages permanently</p>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Confirm delete all modal */}
      {confirmDeleteAll && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-card rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-red-100 dark:bg-red-950 flex items-center justify-center mx-auto">
              <Trash2 size={24} className="text-red-500" />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-foreground text-lg">Delete All Conversations?</h3>
              <p className="text-sm text-muted-foreground mt-1">All messages will be permanently deleted. This cannot be undone.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setConfirmDeleteAll(false)} className="flex-1 py-3 rounded-2xl border-2 border-border text-sm font-semibold text-foreground">
                Cancel
              </button>
              <button onClick={handleDeleteAll} disabled={deletingAll} className="flex-1 py-3 rounded-2xl bg-red-500 text-white text-sm font-bold disabled:opacity-60">
                {deletingAll ? 'Deleting…' : 'Delete All'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
