import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { Settings, Share2, MoreVertical, Star, ShoppingBag, Users, TrendingUp, Edit3, Trophy, Zap, Award, Shield, X, LogOut, Moon, Sun, Trash2, ChevronRight, QrCode, Gift, Wallet, AlertTriangle, Package, Archive, Tag, MoreHorizontal, Pencil } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { SkeletonProfile } from '@/components/ui/SkeletonCard';
import { ProductCard } from '@/components/ui/ProductCard';
import { getSellerProducts, getFavorites, deleteProduct, archiveProduct, markAsSold } from '@/services/products';
import { getAchievements, getStats, getFollowerCount, getFollowingCount, avatarUrl } from '@/services/users';
import { getMyReviews } from '@/services/reviews';
import { signOut } from '@/services/auth';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import type { Product, Review, Achievement } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Link } from 'wouter';

const TABS = ['Listings', 'Drafts', 'Sold', 'Saved', 'Reviews'] as const;
type Tab = typeof TABS[number];

const ACHIEVEMENT_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  top_seller: Trophy,
  fast_responder: Zap,
  hundred_sales: ShoppingBag,
  five_star: Star,
  power_seller: Award,
  trusted: Shield,
};

interface ProductActionMenuProps {
  product: Product;
  onClose: () => void;
  onDeleted: (id: string) => void;
  onArchived: (id: string) => void;
  onSold: (id: string) => void;
}

function ProductActionMenu({ product, onClose, onDeleted, onArchived, onSold }: ProductActionMenuProps) {
  const [, setLocation] = useLocation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    setLoading(true);
    try {
      await deleteProduct(product.id);
      onDeleted(product.id);
      toast.success('Product deleted');
      onClose();
    } catch { toast.error('Could not delete product'); }
    finally { setLoading(false); }
  };

  const handleArchive = async () => {
    setLoading(true);
    try {
      await archiveProduct(product.id);
      onArchived(product.id);
      toast.success('Product archived');
      onClose();
    } catch { toast.error('Could not archive'); }
    finally { setLoading(false); }
  };

  const handleSold = async () => {
    setLoading(true);
    try {
      await markAsSold(product.id);
      onSold(product.id);
      toast.success('Marked as sold');
      onClose();
    } catch { toast.error('Could not update status'); }
    finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end" onClick={onClose}>
      <div className="bg-white dark:bg-card rounded-t-3xl w-full p-5 space-y-1" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 border border-border">
            <img src={product.product_images?.[0]?.url ?? ''} alt={product.title} className="w-full h-full object-cover" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-foreground text-sm truncate">{product.title}</p>
            <p className="text-xs text-muted-foreground">₹{((product.price_cents ?? 0) / 100).toLocaleString('en-IN')}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center">
            <X size={16} />
          </button>
        </div>

        {[
          { icon: Pencil, label: 'Edit Product', color: 'text-foreground', action: () => { onClose(); setLocation(`/product/${product.id}/edit`); } },
          { icon: Tag, label: 'Mark as Sold', color: 'text-emerald-600', action: handleSold },
          { icon: Archive, label: 'Archive Listing', color: 'text-amber-600', action: handleArchive },
          { icon: Trash2, label: 'Delete Product', color: 'text-destructive', action: () => setConfirmDelete(true) },
        ].map(({ icon: Icon, label, color, action }) => (
          <button
            key={label}
            onClick={action}
            disabled={loading}
            className={cn('w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl hover:bg-secondary/60 transition-colors', color)}
          >
            <Icon size={18} />
            <span className="text-sm font-medium">{label}</span>
          </button>
        ))}

        {confirmDelete && (
          <div className="mt-3 p-4 bg-red-50 dark:bg-red-950 rounded-2xl border border-red-200 dark:border-red-800 space-y-3">
            <p className="text-sm font-semibold text-red-700 dark:text-red-300">Delete "{product.title}"?</p>
            <p className="text-xs text-red-600 dark:text-red-400">This is permanent and cannot be undone.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(false)} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold">Cancel</button>
              <button onClick={handleDelete} disabled={loading} className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-bold disabled:opacity-60">
                {loading ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MyProductCard({ product, onDeleted, onArchived, onSold }: { product: Product; onDeleted: (id: string) => void; onArchived: (id: string) => void; onSold: (id: string) => void }) {
  const [showActions, setShowActions] = useState(false);
  return (
    <div className="relative">
      <ProductCard product={product} />
      <button
        onClick={e => { e.stopPropagation(); e.preventDefault(); setShowActions(true); }}
        className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-white/90 dark:bg-card/90 backdrop-blur-sm shadow border border-border flex items-center justify-center z-10"
      >
        <MoreHorizontal size={13} className="text-foreground" />
      </button>
      {showActions && (
        <ProductActionMenu
          product={product}
          onClose={() => setShowActions(false)}
          onDeleted={onDeleted}
          onArchived={onArchived}
          onSold={onSold}
        />
      )}
    </div>
  );
}

export default function ProfilePage() {
  const [, setLocation] = useLocation();
  const { user, profile, refreshProfile } = useAuth();
  const { dark, toggle } = useTheme();
  const [tab, setTab] = useState<Tab>('Listings');
  const [listings, setListings] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Product[]>([]);
  const [sold, setSold] = useState<Product[]>([]);
  const [saved, setSaved] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [stats, setStats] = useState<{ listings: number; sold: number }>({ listings: 0, sold: 0 });
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showMenu, setShowMenu] = useState(false);
  const [showInvite, setShowInvite] = useState(false);

  void refreshProfile;

  useEffect(() => {
    if (!user) { setLocation('/login'); return; }
    Promise.all([
      getStats(user.id),
      getFollowerCount(user.id),
      getFollowingCount(user.id),
      getAchievements(user.id),
    ]).then(([s, fl, fg, ach]) => {
      setStats(s as typeof stats);
      setFollowers(fl);
      setFollowing(fg);
      setAchievements(ach);
      setLoading(false);
    });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (tab === 'Listings' && listings.length === 0) getSellerProducts(user.id, 'active').then(setListings);
    if (tab === 'Drafts' && drafts.length === 0) getSellerProducts(user.id, 'draft').then(setDrafts);
    if (tab === 'Sold' && sold.length === 0) getSellerProducts(user.id, 'sold').then(setSold);
    if (tab === 'Saved' && saved.length === 0) getFavorites(user.id).then(setSaved);
    if (tab === 'Reviews' && reviews.length === 0) getMyReviews().then(setReviews);
  }, [tab, user]);

  const handleLogout = async () => {
    await signOut();
    setLocation('/login');
  };

  const copyReferral = () => {
    navigator.clipboard.writeText(profile?.referral_code ?? '');
    toast.success('Referral code copied');
  };

  const handleProductDeleted = (id: string) => {
    setListings(p => p.filter(x => x.id !== id));
    setDrafts(p => p.filter(x => x.id !== id));
  };
  const handleProductArchived = (id: string) => {
    setListings(p => p.filter(x => x.id !== id));
  };
  const handleProductSold = (id: string) => {
    setListings(p => p.filter(x => x.id !== id));
    const moved = listings.find(x => x.id === id);
    if (moved) setSold(p => [{ ...moved, status: 'sold' } as Product, ...p]);
  };

  if (!user) return null;
  if (loading) return <Layout><SkeletonProfile /></Layout>;

  const currentProfile = profile;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center justify-between">
        <h1 className="text-base font-bold text-foreground">My Profile</h1>
        <div className="flex items-center gap-2">
          <button onClick={() => { const url = window.location.href; navigator.clipboard.writeText(url); toast.success('Profile link copied'); }} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
            <Share2 size={16} />
          </button>
          <button onClick={() => setShowMenu(true)} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
            <MoreVertical size={16} />
          </button>
        </div>
      </div>

      <div className="px-4 py-4 space-y-5">
        {/* Profile header */}
        <div className="bg-gradient-to-br from-pink-50 to-rose-50 dark:from-card dark:to-secondary rounded-3xl p-5">
          <div className="flex items-start gap-4">
            <div className="relative flex-shrink-0">
              <img src={avatarUrl(currentProfile ?? {}, 80)} alt={currentProfile?.display_name} className="w-20 h-20 rounded-full object-cover ring-4 ring-white dark:ring-card shadow-md" />
              {currentProfile?.verified && <div className="absolute -bottom-1 -right-1"><VerifiedBadge size="md" /></div>}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-foreground">{currentProfile?.display_name ?? currentProfile?.handle}</h2>
                {currentProfile?.verified && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-pink-100 dark:bg-pink-950 text-pink-600 border border-pink-200">Verified</span>}
              </div>
              <p className="text-sm text-muted-foreground">@{currentProfile?.handle}</p>
              {(currentProfile?.rating ?? 0) > 0 && (
                <div className="flex items-center gap-1.5 mt-1">
                  <Star size={13} className="text-amber-400 fill-amber-400" />
                  <span className="text-sm font-semibold text-foreground">{currentProfile?.rating?.toFixed(1)}</span>
                  <span className="text-xs text-muted-foreground">({currentProfile?.review_count} reviews)</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-4 mt-4">
            {[
              { label: 'Listings', value: stats.listings },
              { label: 'Followers', value: followers, href: `/profile/${user.id}/followers` },
              { label: 'Following', value: following, href: `/profile/${user.id}/following` },
            ].map(({ label, value, href }) => (
              <div key={label} className={cn('text-center flex-1', href ? 'cursor-pointer' : '')} onClick={() => href && setLocation(href)}>
                <div className="text-xl font-bold text-foreground">{value >= 1000 ? `${(value / 1000).toFixed(1)}K` : value}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>

          <Link href="/settings">
            <button className="w-full mt-4 py-2.5 rounded-xl border-2 border-primary/30 text-primary text-sm font-semibold hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-2">
              <Edit3 size={14} />Edit Profile
            </button>
          </Link>

          {currentProfile?.bio && <p className="text-sm text-muted-foreground mt-3">{currentProfile.bio}</p>}
        </div>

        {/* Wallet Card */}
        <div onClick={() => setLocation('/wallet')} className="bg-gradient-to-br from-primary to-pink-600 rounded-2xl p-4 cursor-pointer text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Wallet size={20} />
            </div>
            <div>
              <p className="text-xs opacity-80">Wallet Balance</p>
              <p className="text-xl font-bold">${((currentProfile?.wallet_balance_cents ?? 0) / 100).toFixed(2)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 text-sm font-semibold opacity-90">Manage <ChevronRight size={16} /></div>
        </div>

        {/* Suspension Notice */}
        {currentProfile?.status === 'suspended' && (
          <div onClick={() => setLocation('/appeals')} className="bg-red-50 dark:bg-red-950 border-2 border-red-200 dark:border-red-800 rounded-2xl p-4 cursor-pointer flex items-start gap-3">
            <AlertTriangle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-bold text-red-700 dark:text-red-300">Account Suspended</p>
              <p className="text-sm text-red-600 dark:text-red-400 mt-0.5">{currentProfile.suspension_reason ?? 'Policy violation'}</p>
              <p className="text-xs text-red-500 mt-1 font-semibold">Tap to appeal →</p>
            </div>
          </div>
        )}

        {/* My Shop preview */}
        {listings.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-foreground">My Shop</h3>
              <button onClick={() => setTab('Listings')} className="text-xs font-semibold text-primary">See Shop</button>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {listings.slice(0, 5).map(p => (
                <Link key={p.id} href={`/product/${p.id}`}>
                  <div className="w-20 h-20 rounded-2xl overflow-hidden flex-shrink-0 border border-border">
                    <img src={p.product_images?.[0]?.url ?? ''} alt={p.title} className="w-full h-full object-cover" />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Stats */}
        <section>
          <h3 className="font-bold text-foreground mb-3">My Stats</h3>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Total Sales', value: `₹${((currentProfile?.total_sales ?? 0)).toLocaleString('en-IN')}`, sub: '+18% this month', subColor: 'text-emerald-500' },
              { label: 'Items Sold', value: stats.sold ?? 0, sub: '+24% this month', subColor: 'text-emerald-500' },
              { label: 'Rating', value: (currentProfile?.rating ?? 0).toFixed(1), sub: `${currentProfile?.review_count ?? 0} reviews`, subColor: 'text-amber-500' },
            ].map(({ label, value, sub, subColor }) => (
              <div key={label} className="bg-white dark:bg-card rounded-2xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-lg font-bold text-foreground mt-0.5">{value}</p>
                <p className={cn('text-xs font-medium mt-0.5', subColor)}>{sub}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Achievements */}
        {achievements.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-foreground">Achievements</h3>
              <button className="text-xs font-semibold text-primary">See All</button>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scrollbar">
              {achievements.map(a => {
                const Icon = ACHIEVEMENT_ICONS[a.type] ?? Trophy;
                return (
                  <div key={a.id} className="flex flex-col items-center gap-1.5 flex-shrink-0 w-16">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-100 to-orange-100 dark:from-amber-950 dark:to-orange-950 flex items-center justify-center border-2 border-amber-200 dark:border-amber-800">
                      <Icon size={20} className="text-amber-500" />
                    </div>
                    <span className="text-[10px] text-center text-muted-foreground leading-tight">{a.title}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Tabs */}
        <section>
          <div className="flex border-b border-border overflow-x-auto no-scrollbar">
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)} className={cn('flex-shrink-0 px-3 py-2.5 text-sm font-medium transition-all border-b-2 whitespace-nowrap', tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}>
                {t === 'Drafts' ? `Drafts${drafts.length > 0 ? ` (${drafts.length})` : ''}` : t}
              </button>
            ))}
          </div>

          <div className="pt-4">
            {tab === 'Listings' && (
              listings.length === 0
                ? <EmptyState icon={ShoppingBag} text="No active listings" cta="Post a product" href="/post" />
                : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {listings.map(p => (
                      <MyProductCard
                        key={p.id}
                        product={p}
                        onDeleted={handleProductDeleted}
                        onArchived={handleProductArchived}
                        onSold={handleProductSold}
                      />
                    ))}
                  </div>
                )
            )}

            {tab === 'Drafts' && (
              drafts.length === 0
                ? <EmptyState icon={Package} text="No drafts saved" cta="Start a new listing" href="/post" />
                : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {drafts.map(p => (
                      <div key={p.id} className="relative">
                        <ProductCard product={p} />
                        <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">DRAFT</div>
                        <button
                          onClick={() => setLocation(`/product/${p.id}/edit`)}
                          className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-white/90 dark:bg-card/90 backdrop-blur-sm shadow border border-border flex items-center justify-center z-10"
                        >
                          <Pencil size={13} className="text-foreground" />
                        </button>
                      </div>
                    ))}
                  </div>
                )
            )}

            {tab === 'Sold' && (
              sold.length === 0
                ? <EmptyState icon={TrendingUp} text="No sold items yet" />
                : <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{sold.map(p => <ProductCard key={p.id} product={p} />)}</div>
            )}

            {tab === 'Saved' && (
              saved.length === 0
                ? <EmptyState icon={Star} text="No saved products" cta="Browse products" href="/" />
                : <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{saved.map(p => <ProductCard key={p.id} product={p} />)}</div>
            )}

            {tab === 'Reviews' && (
              reviews.length === 0
                ? <EmptyState icon={Star} text="No reviews yet" />
                : (
                  <div className="space-y-3">
                    {reviews.map(r => (
                      <div key={r.id} className="bg-white dark:bg-card rounded-2xl border border-border p-4">
                        <div className="flex items-center gap-2 mb-2">
                          <div className="flex">{Array.from({ length: 5 }).map((_, i) => <Star key={i} size={13} className={i < r.rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground'} />)}</div>
                          <span className="text-xs text-muted-foreground">{r.profiles?.handle}</span>
                        </div>
                        {r.body && <p className="text-sm text-foreground">{r.body}</p>}
                      </div>
                    ))}
                  </div>
                )
            )}
          </div>
        </section>
      </div>

      {/* Profile Menu Drawer */}
      {showMenu && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end" onClick={() => setShowMenu(false)}>
          <div className="bg-white dark:bg-card rounded-t-3xl w-full max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 px-5 py-5 border-b border-border">
              <img src={avatarUrl(currentProfile ?? {}, 48)} alt="" className="w-12 h-12 rounded-full object-cover" />
              <div>
                <p className="font-bold text-foreground">{currentProfile?.display_name ?? currentProfile?.handle}</p>
                <p className="text-sm text-muted-foreground">@{currentProfile?.handle}</p>
              </div>
              <button onClick={() => setShowMenu(false)} className="ml-auto w-8 h-8 rounded-full bg-secondary flex items-center justify-center"><X size={16} /></button>
            </div>

            <div className="divide-y divide-border">
              {[
                { icon: Users, label: 'View Full Profile', href: `/profile/${user.id}` },
                { icon: ShoppingBag, label: 'My Listings', cb: () => { setTab('Listings'); setShowMenu(false); } },
                { icon: Package, label: 'My Drafts', cb: () => { setTab('Drafts'); setShowMenu(false); } },
                { icon: TrendingUp, label: 'Sold Items', cb: () => { setTab('Sold'); setShowMenu(false); } },
                { icon: Trophy, label: 'Achievements', cb: () => {} },
                { icon: Star, label: 'Saved Items', cb: () => { setTab('Saved'); setShowMenu(false); } },
                { icon: Star, label: 'My Reviews', cb: () => { setTab('Reviews'); setShowMenu(false); } },
                { icon: Package, label: 'My Orders', href: '/orders' },
                { icon: Wallet, label: 'Seller Wallet', href: '/wallet' },
                { icon: Shield, label: 'Appeals', href: '/appeals' },
                { icon: Settings, label: 'Settings', href: '/settings' },
                { icon: QrCode, label: 'Help & Support', href: '/settings' },
                { icon: Gift, label: 'Invite & Earn', cb: () => { setShowMenu(false); setShowInvite(true); } },
              ].map(({ icon: Icon, label, href, cb }) => (
                <button key={label} onClick={() => { setShowMenu(false); if (cb) cb(); else if (href) setLocation(href); }} className="w-full flex items-center gap-3 px-5 py-4 hover:bg-secondary/40 transition-colors">
                  <Icon size={18} className="text-muted-foreground flex-shrink-0" />
                  <span className="flex-1 text-sm text-foreground text-left">{label}</span>
                  <ChevronRight size={16} className="text-muted-foreground" />
                </button>
              ))}

              <button onClick={() => { toggle(); setShowMenu(false); }} className="w-full flex items-center gap-3 px-5 py-4 hover:bg-secondary/40 transition-colors">
                {dark ? <Sun size={18} className="text-muted-foreground" /> : <Moon size={18} className="text-muted-foreground" />}
                <span className="flex-1 text-sm text-foreground text-left">Dark Mode</span>
                <div className={cn('w-10 h-6 rounded-full transition-all relative', dark ? 'bg-primary' : 'bg-secondary border border-border')}>
                  <div className={cn('absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all', dark ? 'left-5' : 'left-1')} />
                </div>
              </button>

              <button onClick={() => { setShowMenu(false); handleLogout(); }} className="w-full flex items-center gap-3 px-5 py-4 hover:bg-secondary/40 transition-colors">
                <LogOut size={18} className="text-muted-foreground" />
                <span className="text-sm text-foreground">Logout</span>
              </button>

              <Link href="/settings">
                <button onClick={() => setShowMenu(false)} className="w-full flex items-center gap-3 px-5 py-4 hover:bg-secondary/40 transition-colors">
                  <Trash2 size={18} className="text-destructive" />
                  <span className="text-sm text-destructive">Delete Account</span>
                </button>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Invite modal */}
      {showInvite && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-card rounded-3xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-foreground">Invite & Earn</h3>
              <button onClick={() => setShowInvite(false)}><X size={20} /></button>
            </div>
            <div className="bg-gradient-to-br from-pink-50 to-rose-50 dark:from-secondary dark:to-card rounded-2xl p-4 text-center">
              <Gift size={32} className="text-primary mx-auto mb-2" />
              <p className="font-bold text-foreground">Get 2 days free boost</p>
              <p className="text-sm text-muted-foreground mt-1">Invite 10 friends to sign up and earn a free 2-day listing boost</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Your referral code</p>
              <div className="flex gap-2">
                <div className="flex-1 px-4 py-3 rounded-xl bg-secondary border border-border font-mono font-bold text-primary text-sm">{currentProfile?.referral_code ?? 'Loading...'}</div>
                <button onClick={copyReferral} className="px-4 py-3 rounded-xl bg-primary text-white text-sm font-semibold">Copy</button>
              </div>
            </div>
            <div className="h-2 rounded-full bg-secondary overflow-hidden">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: '30%' }} />
            </div>
            <p className="text-xs text-center text-muted-foreground">3/10 signups — keep going!</p>
            <button onClick={() => { const url = `${window.location.origin}?ref=${currentProfile?.referral_code}`; navigator.clipboard.writeText(url); toast.success('Invite link copied'); }} className="w-full btn-primary">Share Invite Link</button>
          </div>
        </div>
      )}
    </Layout>
  );
}

function EmptyState({ icon: Icon, text, cta, href }: { icon: React.ComponentType<{ size?: number; className?: string }>; text: string; cta?: string; href?: string }) {
  const [, setLocation] = useLocation();
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center mb-3">
        <Icon size={24} className="text-muted-foreground" />
      </div>
      <p className="text-sm text-muted-foreground">{text}</p>
      {cta && href && <button onClick={() => setLocation(href)} className="mt-3 btn-primary text-sm px-4 py-2">{cta}</button>}
    </div>
  );
}
