import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'wouter';
import { ArrowLeft, MessageCircle, UserPlus, UserCheck, Star, MapPin, Calendar, ShoppingBag } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { SkeletonProfile } from '@/components/ui/SkeletonCard';
import { ProductCard } from '@/components/ui/ProductCard';
import { getProfile, followUser, unfollowUser, isFollowing, getFollowerCount, getFollowingCount, getStats, avatarUrl } from '@/services/users';
import { getSellerProducts } from '@/services/products';
import { getReviews, createReview, replyToReview } from '@/services/reviews';
import { getOrCreateChat } from '@/services/messages';
import { useAuth } from '@/contexts/AuthContext';
import type { Profile, Product, Review } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { format } from 'date-fns';

function ReviewCard({ review, isOwn }: { review: Review; isOwn: boolean }) {
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState(review.seller_reply ?? '');
  const [replied, setReplied] = useState(!!review.seller_reply);
  const [submitting, setSubmitting] = useState(false);

  const handleReply = async () => {
    if (!replyText.trim()) return;
    setSubmitting(true);
    try {
      await replyToReview(review.id, replyText.trim());
      setReplied(true);
      setShowReply(false);
    } catch { /* ignore */ } finally { setSubmitting(false); }
  };

  return (
    <div className="bg-white dark:bg-card rounded-2xl border border-border p-4 space-y-3">
      <div className="flex items-start gap-3">
        <img src={avatarUrl(review.profiles ?? {}, 36)} alt="" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-foreground truncate">{review.profiles?.display_name ?? review.profiles?.handle ?? 'Buyer'}</span>
            <span className="text-[10px] text-muted-foreground flex-shrink-0">{format(new Date(review.created_at), 'MMM d, yyyy')}</span>
          </div>
          <div className="flex items-center gap-2 mt-0.5">
            <div className="flex gap-0.5">{[1,2,3,4,5].map(i => <Star key={i} size={11} className={i <= review.rating ? 'text-amber-400 fill-amber-400' : 'text-border'} />)}</div>
            {review.order_id && <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-1.5 py-0.5 rounded-full">✓ Verified Purchase</span>}
          </div>
        </div>
      </div>

      {review.body && <p className="text-sm text-foreground leading-relaxed">{review.body}</p>}

      {replied && replyText && (
        <div className="bg-secondary rounded-xl p-3 space-y-1 border-l-2 border-primary">
          <p className="text-[10px] font-bold text-primary uppercase tracking-wide">Seller's Reply</p>
          <p className="text-xs text-foreground">{replyText}</p>
        </div>
      )}

      {isOwn && !replied && (
        showReply ? (
          <div className="space-y-2">
            <textarea
              value={replyText}
              onChange={e => setReplyText(e.target.value)}
              placeholder="Reply to this review..."
              rows={2}
              className="w-full px-3 py-2 rounded-xl border border-input bg-secondary/40 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <div className="flex gap-2">
              <button onClick={() => setShowReply(false)} className="flex-1 py-2 rounded-lg border border-border text-xs text-muted-foreground">Cancel</button>
              <button onClick={handleReply} disabled={submitting} className="flex-1 py-2 rounded-lg bg-primary text-white text-xs font-semibold disabled:opacity-50">
                {submitting ? 'Posting…' : 'Post Reply'}
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => setShowReply(true)} className="text-xs font-semibold text-primary">+ Reply to review</button>
        )
      )}
    </div>
  );
}

const TABS = ['Listings', 'Sold', 'Reviews'] as const;
type Tab = typeof TABS[number];

export default function SellerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [sold, setSold] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [isFollowingState, setIsFollowingState] = useState(false);
  const [stats, setStats] = useState<{ listings: number; sold: number }>({ listings: 0, sold: 0 });
  const [tab, setTab] = useState<Tab>('Listings');
  const [loading, setLoading] = useState(true);
  const [showReview, setShowReview] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      getProfile(id),
      getFollowerCount(id),
      getFollowingCount(id),
      getStats(id),
      getSellerProducts(id, 'active'),
      getSellerProducts(id, 'sold'),
      getReviews(id),
      user ? isFollowing(id) : Promise.resolve(false),
    ]).then(([p, fl, fg, st, prods, soldProds, revs, isF]) => {
      setProfile(p);
      setFollowers(fl);
      setFollowing(fg);
      setStats(st as typeof stats);
      setProducts(prods);
      setSold(soldProds);
      setReviews(revs);
      setIsFollowingState(isF as boolean);
      setLoading(false);
    });
  }, [id, user]);

  const handleFollow = async () => {
    if (!user) { toast.error('Sign in to follow sellers'); return; }
    try {
      if (isFollowingState) { await unfollowUser(id!); setIsFollowingState(false); setFollowers(f => f - 1); }
      else { await followUser(id!); setIsFollowingState(true); setFollowers(f => f + 1); }
    } catch { toast.error('Could not update'); }
  };

  const handleMessage = async () => {
    if (!user) { toast.error('Sign in to message sellers'); return; }
    try {
      const result = await getOrCreateChat(id!, products[0]?.id ?? '');
      setLocation(`/chats/${result.chat.id}`);
    } catch (e: unknown) { toast.error((e as Error).message); }
  };

  const handleReview = async () => {
    if (!user) { toast.error('Sign in to review'); return; }
    try {
      const r = await createReview(id!, null, reviewRating, reviewComment);
      setReviews(prev => [r, ...prev]);
      setShowReview(false);
      setReviewComment('');
      toast.success('Review posted');
    } catch { toast.error('Could not post review'); }
  };

  if (loading) return <Layout><SkeletonProfile /></Layout>;
  if (!profile) return <Layout><div className="p-8 text-center text-muted-foreground">Seller not found</div></Layout>;

  const isOwn = user?.id === profile.id;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => setLocation(-1 as unknown as string)} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground flex-1 truncate">{profile.display_name ?? profile.handle}</h1>
      </div>

      <div className="px-4 py-4 space-y-5">
        {/* Profile header */}
        <div className="bg-gradient-to-br from-pink-50 to-rose-50 dark:from-card dark:to-secondary rounded-3xl p-5">
          <div className="flex items-start gap-4">
            <div className="relative flex-shrink-0">
              <img src={avatarUrl(profile, 80)} alt={profile.display_name} className="w-20 h-20 rounded-full object-cover ring-4 ring-white dark:ring-card shadow-md" />
              {profile.verified && (
                <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-pink-500 flex items-center justify-center ring-2 ring-white dark:ring-card">
                  <VerifiedBadge size="sm" />
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-foreground">{profile.display_name ?? profile.handle}</h2>
                {profile.verified && <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-pink-100 dark:bg-pink-950 text-pink-600 border border-pink-200">Verified</span>}
              </div>
              <p className="text-sm text-muted-foreground">@{profile.handle}</p>
              {profile.rating > 0 && (
                <div className="flex items-center gap-1.5 mt-1">
                  <Star size={13} className="text-amber-400 fill-amber-400" />
                  <span className="text-sm font-semibold text-foreground">{profile.rating.toFixed(1)}</span>
                  <span className="text-xs text-muted-foreground">({profile.review_count} Reviews)</span>
                </div>
              )}
            </div>
          </div>

          {/* Stats */}
          <div className="flex gap-4 mt-4 text-center">
            {[
              { label: 'Listings', value: stats.listings },
              { label: 'Followers', value: followers },
              { label: 'Following', value: following },
            ].map(({ label, value }) => (
              <div key={label} className="flex-1">
                <div className="text-xl font-bold text-foreground">{value >= 1000 ? `${(value / 1000).toFixed(1)}K` : value}</div>
                <div className="text-xs text-muted-foreground">{label}</div>
              </div>
            ))}
          </div>

          {!isOwn && (
            <div className="flex gap-2 mt-4">
              <button onClick={handleFollow} className={cn('flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all', isFollowingState ? 'border-border text-muted-foreground bg-secondary' : 'bg-primary border-primary text-white hover:opacity-90')}>
                {isFollowingState ? <><UserCheck size={14} />Following</> : <><UserPlus size={14} />Follow</>}
              </button>
              <button onClick={handleMessage} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold border-2 border-primary text-primary hover:bg-primary hover:text-white transition-all">
                <MessageCircle size={14} />Message
              </button>
            </div>
          )}

          {profile.bio && <p className="text-sm text-muted-foreground mt-3">{profile.bio}</p>}
          <div className="flex flex-wrap gap-3 mt-3 text-xs text-muted-foreground">
            {profile.location && <span className="flex items-center gap-1"><MapPin size={11} />{profile.location}</span>}
            {profile.created_at && <span className="flex items-center gap-1"><Calendar size={11} />Joined {format(new Date(profile.created_at), 'MMM yyyy')}</span>}
          </div>
        </div>

        {/* Shop preview */}
        {products.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-foreground">Shop</h3>
              <button onClick={() => setTab('Listings')} className="text-xs font-semibold text-primary">See All</button>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {products.slice(0, 5).map(p => (
                <div key={p.id} onClick={() => setLocation(`/product/${p.id}`)} className="w-20 h-20 rounded-2xl overflow-hidden flex-shrink-0 border border-border cursor-pointer hover:border-pink-300 transition-colors">
                  <img src={p.product_images?.[0]?.url ?? ''} alt={p.title} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Seller stats */}
        <section>
          <h3 className="font-bold text-foreground mb-3">Seller Stats</h3>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: 'Total Sales', value: `₹${(profile.total_sales ?? 0).toLocaleString('en-IN')}`, sub: 'earnings', color: 'text-primary' },
              { label: 'Rating', value: profile.rating.toFixed(1), sub: `${profile.review_count} reviews`, color: 'text-amber-500' },
              { label: 'Listings', value: stats.listings, sub: 'active', color: 'text-emerald-500' },
            ].map(({ label, value, sub, color }) => (
              <div key={label} className="bg-white dark:bg-card rounded-2xl border border-border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className={cn('text-lg font-bold mt-0.5', color)}>{value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tabs */}
        <section>
          <div className="flex border-b border-border mb-4">
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)} className={cn('flex-1 py-2.5 text-sm font-medium transition-all border-b-2', tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}>
                {t}
              </button>
            ))}
          </div>

          {tab === 'Listings' && (
            products.length === 0 ? <div className="text-center py-10"><ShoppingBag size={32} className="text-muted-foreground mx-auto mb-2" /><p className="text-sm text-muted-foreground">No active listings</p></div> :
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{products.map(p => <ProductCard key={p.id} product={p} />)}</div>
          )}
          {tab === 'Sold' && (
            sold.length === 0 ? <div className="text-center py-10"><p className="text-sm text-muted-foreground">No sold items</p></div> :
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{sold.map(p => <ProductCard key={p.id} product={p} />)}</div>
          )}
          {tab === 'Reviews' && (
            <>
              {/* Rating summary */}
              {reviews.length > 0 && (
                <div className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-card dark:to-secondary rounded-2xl p-4 mb-4 flex items-center gap-4">
                  <div className="text-center flex-shrink-0">
                    <p className="text-4xl font-black text-amber-500">{profile.rating.toFixed(1)}</p>
                    <div className="flex justify-center gap-0.5 mt-1">
                      {[1,2,3,4,5].map(i => <Star key={i} size={12} className={i <= Math.round(profile.rating) ? 'text-amber-400 fill-amber-400' : 'text-border'} />)}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{profile.review_count} reviews</p>
                  </div>
                  <div className="flex-1 space-y-1.5">
                    {[5,4,3,2,1].map(star => {
                      const count = reviews.filter(r => Math.round(r.rating) === star).length;
                      const pct = reviews.length > 0 ? (count / reviews.length) * 100 : 0;
                      return (
                        <div key={star} className="flex items-center gap-2">
                          <span className="text-[10px] text-muted-foreground w-3 text-right">{star}</span>
                          <div className="flex-1 h-1.5 rounded-full bg-border overflow-hidden">
                            <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[10px] text-muted-foreground w-3">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {!isOwn && user && (
                <button onClick={() => setShowReview(true)} className="w-full btn-primary mb-4 flex items-center justify-center gap-2 py-3">
                  <Star size={16} />Write a Review
                </button>
              )}

              {reviews.length === 0
                ? <div className="text-center py-10"><Star size={32} className="text-muted-foreground mx-auto mb-2" /><p className="text-sm text-muted-foreground">No reviews yet — be the first!</p></div>
                : (
                  <div className="space-y-3">
                    {reviews.map(r => (
                      <ReviewCard key={r.id} review={r} isOwn={isOwn} />
                    ))}
                  </div>
                )}
            </>
          )}
        </section>
      </div>

      {/* Review Modal */}
      {showReview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-card rounded-3xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-foreground">Write a Review</h3>
            <div className="flex gap-1 justify-center">
              {[1,2,3,4,5].map(i => <button key={i} onClick={() => setReviewRating(i)}><Star size={32} className={i <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground'} /></button>)}
            </div>
            <textarea value={reviewComment} onChange={e => setReviewComment(e.target.value)} placeholder="Share your experience..." rows={4} className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none" />
            <div className="flex gap-3">
              <button onClick={() => setShowReview(false)} className="flex-1 py-3 rounded-xl border border-border text-muted-foreground text-sm">Cancel</button>
              <button onClick={handleReview} className="flex-1 btn-primary py-3">Post Review</button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
