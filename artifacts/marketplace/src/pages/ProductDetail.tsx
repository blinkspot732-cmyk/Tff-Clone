import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'wouter';
import { ArrowLeft, Heart, Share2, MessageCircle, MapPin, Star, ChevronLeft, ChevronRight, Flag, Ban, UserPlus, UserCheck, ShoppingBag, CheckCircle2, X } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { SkeletonCard } from '@/components/ui/SkeletonCard';
import { getProduct, getRelatedProducts, toggleFavorite, isFavorited } from '@/services/products';
import { followUser, unfollowUser, isFollowing, blockUser, reportUser, avatarUrl } from '@/services/users';
import { getOrCreateChat, sendMessage } from '@/services/messages';
import { getReviews, createReview, likeReview, replyToReview } from '@/services/reviews';
import { useAuth } from '@/contexts/AuthContext';
import { ProductCard } from '@/components/ui/ProductCard';
import { toast } from 'sonner';
import type { Product, Review } from '@/lib/supabase';
import { formatPrice } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { Link } from 'wouter';

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [imgIndex, setImgIndex] = useState(0);
  const [favorited, setFavorited] = useState(false);
  const [following, setFollowing] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [showReplyFor, setShowReplyFor] = useState<string | null>(null);
  const [messagingLoading, setMessagingLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      getProduct(id),
      isFavorited(id),
    ]).then(([p, fav]) => {
      setProduct(p);
      setFavorited(fav);
      if (p?.category_id) getRelatedProducts(id, p.category_id).then(setRelated);
      if (p?.seller_id) {
        getReviews(p.seller_id).then(setReviews);
        if (user) isFollowing(p.seller_id).then(setFollowing);
      }
      setLoading(false);
    });
  }, [id, user]);

  const images = (product?.product_images ?? []).sort((a, b) => a.sort_order - b.sort_order);

  const handleFavorite = async () => {
    if (!user) { toast.error('Sign in to save products'); return; }
    try {
      const next = await toggleFavorite(id!);
      setFavorited(next);
      toast.success(next ? 'Saved to favorites' : 'Removed from favorites');
    } catch { toast.error('Could not update'); }
  };

  const handleFollow = async () => {
    if (!user || !product) return;
    try {
      if (following) { await unfollowUser(product.seller_id); setFollowing(false); }
      else { await followUser(product.seller_id); setFollowing(true); }
    } catch { toast.error('Could not update'); }
  };

  const handleMessage = async () => {
    if (!user) { toast.error('Sign in to message sellers'); return; }
    if (!product) return;
    setMessagingLoading(true);
    try {
      const { chat, isNew } = await getOrCreateChat(product.seller_id, product.id);
      // If new chat, send an auto-intro message so seller knows what product the buyer is interested in
      if (isNew) {
        await sendMessage(chat.id, `Hi! I'm interested in your listing: "${product.title}" (${formatPrice(product.price_cents, product.currency)}). Is it still available?`);
      }
      setLocation(`/chats/${chat.id}`);
    } catch (e: unknown) {
      toast.error((e as Error).message);
    } finally {
      setMessagingLoading(false);
    }
  };

  const handleReport = async () => {
    if (!reportReason) { toast.error('Select a reason'); return; }
    try {
      await reportUser(product!.seller_id, id!, reportReason, reportDetails);
      toast.success('Report submitted. We will review it shortly.');
      setShowReport(false);
    } catch { toast.error('Could not submit report'); }
  };

  const handleBlock = async () => {
    if (!user || !product) return;
    try {
      await blockUser(product.seller_id);
      toast.success('Seller blocked. Their products will no longer appear.');
      setLocation('/');
    } catch { toast.error('Could not block'); }
  };

  const handleShare = () => {
    const url = window.location.href;
    const text = `Check out ${product?.title} for ${formatPrice(product?.price_cents ?? 0, product?.currency)} on Marketplace! ${url}`;
    if (navigator.share) {
      navigator.share({ title: product?.title ?? '', text, url });
    } else {
      navigator.clipboard.writeText(text);
      toast.success('Link copied to clipboard');
    }
  };

  const handleSubmitReview = async () => {
    if (!user || !product) { toast.error('Sign in to write a review'); return; }
    try {
      const r = await createReview(product.seller_id, id!, reviewRating, reviewComment);
      setReviews(prev => [r, ...prev]);
      setShowReview(false);
      setReviewComment('');
      toast.success('Review posted');
    } catch { toast.error('Could not post review'); }
  };

  const handleReply = async (reviewId: string) => {
    const text = replyText[reviewId];
    if (!text) return;
    try {
      await replyToReview(reviewId, text);
      setReviews(prev => prev.map(r => r.id === reviewId ? { ...r, seller_reply: text } : r));
      setShowReplyFor(null);
      toast.success('Reply posted');
    } catch { toast.error('Could not post reply'); }
  };

  if (loading) return <Layout><div className="grid grid-cols-2 gap-3 p-4">{Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}</div></Layout>;
  if (!product) return <Layout><div className="p-8 text-center text-muted-foreground">Product not found</div></Layout>;

  const seller = product.profiles;
  const displayPrice = formatPrice(product.price_cents, product.currency);
  const hasDiscount = product.original_price_cents != null && product.original_price_cents > product.price_cents;

  return (
    <Layout>
      {/* Image Gallery */}
      <div className="relative bg-secondary aspect-square overflow-hidden">
        {images.length > 0 ? (
          <img src={images[imgIndex]?.url} alt={product.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center"><ShoppingBag size={48} className="text-muted-foreground" /></div>
        )}
        <button onClick={() => setLocation('/')} className="absolute top-4 left-4 w-9 h-9 rounded-full bg-white/90 dark:bg-card/90 backdrop-blur-sm flex items-center justify-center shadow-sm">
          <ArrowLeft size={18} />
        </button>
        <div className="absolute top-4 right-4 flex gap-2">
          <button onClick={handleFavorite} className={cn('w-9 h-9 rounded-full flex items-center justify-center shadow-sm backdrop-blur-sm', favorited ? 'bg-pink-500 text-white' : 'bg-white/90 dark:bg-card/90 text-foreground')}>
            <Heart size={16} fill={favorited ? 'currentColor' : 'none'} />
          </button>
          <button onClick={handleShare} className="w-9 h-9 rounded-full bg-white/90 dark:bg-card/90 backdrop-blur-sm flex items-center justify-center shadow-sm">
            <Share2 size={16} />
          </button>
        </div>
        {images.length > 1 && (
          <>
            <button onClick={() => setImgIndex(p => Math.max(0, p - 1))} className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/80 flex items-center justify-center"><ChevronLeft size={16} /></button>
            <button onClick={() => setImgIndex(p => Math.min(images.length - 1, p + 1))} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/80 flex items-center justify-center"><ChevronRight size={16} /></button>
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1">
              {images.map((_, i) => <div key={i} className={cn('w-1.5 h-1.5 rounded-full transition-all', i === imgIndex ? 'bg-primary w-4' : 'bg-white/60')} />)}
            </div>
          </>
        )}
      </div>

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div className="flex gap-2 px-4 py-3 overflow-x-auto no-scrollbar border-b border-border">
          {images.map((img, i) => (
            <button key={img.id} onClick={() => setImgIndex(i)} className={cn('w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all', i === imgIndex ? 'border-primary' : 'border-transparent')}>
              <img src={img.url} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}

      <div className="px-4 py-4 space-y-5 pb-24">
        {/* Price + Title */}
        <div>
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-xl font-bold text-foreground leading-tight flex-1">{product.title}</h1>
            <div className="text-right flex-shrink-0">
              <div className="text-xl font-bold text-primary">{displayPrice}</div>
              {hasDiscount && <div className="text-sm text-muted-foreground line-through">{formatPrice(product.original_price_cents!, product.currency)}</div>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            {product.condition && <span className="text-xs px-2.5 py-1 rounded-full bg-secondary text-muted-foreground capitalize">{product.condition}</span>}
            {product.is_negotiable && <span className="text-xs px-2.5 py-1 rounded-full bg-pink-50 text-pink-600 border border-pink-200 font-medium">Negotiable</span>}
            {product.location && <span className="text-xs flex items-center gap-1 text-muted-foreground"><MapPin size={11} />{product.location}</span>}
          </div>
        </div>

        {/* Seller */}
        {seller && (
          <div className="bg-white dark:bg-card rounded-2xl border border-border p-4">
            <div className="flex items-center gap-3">
              <Link href={`/profile/${seller.id}`}>
                <img src={avatarUrl(seller, 48)} alt={seller.display_name} className="w-12 h-12 rounded-full object-cover cursor-pointer ring-2 ring-pink-100" />
              </Link>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <Link href={`/profile/${seller.id}`}><span className="font-semibold text-foreground hover:text-primary cursor-pointer">{seller.display_name ?? seller.handle}</span></Link>
                  {seller.verified && <VerifiedBadge showLabel />}
                </div>
                <p className="text-xs text-muted-foreground">@{seller.handle}</p>
                {seller.rating > 0 && <div className="flex items-center gap-1 mt-0.5"><Star size={11} className="text-amber-400 fill-amber-400" /><span className="text-xs text-muted-foreground">{seller.rating.toFixed(1)} ({seller.review_count})</span></div>}
              </div>
            </div>
            <div className="flex gap-2 mt-3">
              {user?.id !== seller.id && (
                <>
                  <button onClick={handleFollow} className={cn('flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold border-2 transition-all', following ? 'border-border text-muted-foreground' : 'border-primary text-primary hover:bg-primary hover:text-white')}>
                    {following ? <><UserCheck size={14} />Following</> : <><UserPlus size={14} />Follow</>}
                  </button>
                  <button onClick={handleMessage} disabled={messagingLoading} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-primary text-white transition-all hover:opacity-90 disabled:opacity-60">
                    <MessageCircle size={14} />{messagingLoading ? 'Opening...' : 'Message'}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Description */}
        {product.description && (
          <div>
            <h3 className="font-semibold text-foreground mb-2">Description</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">{product.description}</p>
          </div>
        )}

        {/* Tags */}
        {product.tags && product.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {product.tags.map(t => <span key={t} className="text-xs px-2.5 py-1 rounded-full bg-secondary text-muted-foreground">#{t}</span>)}
          </div>
        )}

        {/* Reviews */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-foreground">Reviews ({reviews.length})</h3>
            {user && user.id !== product.seller_id && (
              <button onClick={() => setShowReview(true)} className="text-sm text-primary font-semibold hover:opacity-80">Write a review</button>
            )}
          </div>
          {reviews.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reviews yet. Be the first!</p>
          ) : (
            <div className="space-y-3">
              {reviews.slice(0, 5).map(r => (
                <div key={r.id} className="bg-white dark:bg-card rounded-2xl border border-border p-4">
                  <div className="flex items-start gap-3">
                    <img src={avatarUrl(r.profiles ?? {}, 32)} alt="" className="w-8 h-8 rounded-full object-cover" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">{r.profiles?.display_name ?? r.profiles?.handle ?? 'Buyer'}</span>
                        <div className="flex">{Array.from({ length: 5 }).map((_, i) => <Star key={i} size={11} className={i < r.rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground'} />)}</div>
                      </div>
                      {r.body && <p className="text-sm text-muted-foreground mt-1">{r.body}</p>}
                      <div className="flex items-center gap-3 mt-2">
                        <button onClick={() => likeReview(r.id).then(() => setReviews(prev => prev.map(x => x.id === r.id ? { ...x, likes: x.likes + 1 } : x)))} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
                          <Heart size={11} />{r.likes}
                        </button>
                        {user?.id === product.seller_id && !r.seller_reply && (
                          <button onClick={() => setShowReplyFor(r.id)} className="text-xs text-primary font-medium">Reply</button>
                        )}
                        <span className="text-xs text-muted-foreground ml-auto">{formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                      </div>
                      {showReplyFor === r.id && (
                        <div className="flex gap-2 mt-2">
                          <input value={replyText[r.id] ?? ''} onChange={e => setReplyText(p => ({ ...p, [r.id]: e.target.value }))} placeholder="Write a reply..." className="flex-1 px-3 py-2 rounded-xl border border-input bg-secondary/40 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                          <button onClick={() => handleReply(r.id)} className="px-3 py-2 rounded-xl bg-primary text-white text-sm font-medium">Send</button>
                        </div>
                      )}
                      {r.seller_reply && <div className="mt-2 p-2.5 rounded-xl bg-secondary text-xs text-muted-foreground"><span className="font-semibold text-foreground">Seller:</span> {r.seller_reply}</div>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Related */}
        {related.length > 0 && (
          <div>
            <h3 className="font-semibold text-foreground mb-3">Related Products</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {related.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          </div>
        )}

        {/* Actions */}
        {user && user.id !== product.seller_id && (
          <div className="flex gap-3 pt-2">
            <button onClick={() => setShowReport(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:border-destructive hover:text-destructive transition-all">
              <Flag size={14} />Report
            </button>
            <button onClick={handleBlock} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:border-destructive hover:text-destructive transition-all">
              <Ban size={14} />Block
            </button>
          </div>
        )}
      </div>

      {/* CTA Bar */}
      {user?.id !== product.seller_id && (
        <div className="fixed bottom-16 md:bottom-4 left-0 right-0 md:left-64 px-4 py-3 bg-background/90 backdrop-blur-md border-t border-border">
          <div className="flex gap-2">
            <button onClick={handleFavorite} className={cn('w-12 h-12 rounded-xl border-2 flex items-center justify-center flex-shrink-0 transition-all', favorited ? 'bg-pink-500 border-pink-500 text-white' : 'border-border text-muted-foreground hover:border-primary hover:text-primary')}>
              <Heart size={18} fill={favorited ? 'currentColor' : 'none'} />
            </button>
            <button onClick={handleMessage} disabled={messagingLoading} className="flex-1 btn-primary flex items-center justify-center gap-2 disabled:opacity-60 bg-secondary text-foreground border border-border hover:bg-secondary/80">
              <MessageCircle size={16} />
              {messagingLoading ? 'Opening...' : product.is_negotiable ? 'Negotiate' : 'Message'}
            </button>
            <button
              onClick={() => setLocation(`/product/${id}/checkout`)}
              className="flex-1 btn-primary flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <ShoppingBag size={16} />Order Now
            </button>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {showReport && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end md:items-center justify-center p-4">
          <div className="bg-white dark:bg-card rounded-3xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-foreground">Report Seller</h3>
              <button onClick={() => setShowReport(false)}><X size={20} /></button>
            </div>
            <select value={reportReason} onChange={e => setReportReason(e.target.value)} className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40">
              <option value="">Select reason</option>
              {['Fraud / Scam', 'Fake product', 'Harassment', 'Spam', 'Other'].map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <textarea value={reportDetails} onChange={e => setReportDetails(e.target.value)} placeholder="Additional details..." rows={3} className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none" />
            <button onClick={handleReport} className="w-full btn-primary">Submit Report</button>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {showReview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end md:items-center justify-center p-4">
          <div className="bg-white dark:bg-card rounded-3xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-foreground">Write a Review</h3>
              <button onClick={() => setShowReview(false)}><X size={20} /></button>
            </div>
            <div className="flex gap-1 justify-center">
              {[1,2,3,4,5].map(i => (
                <button key={i} onClick={() => setReviewRating(i)}>
                  <Star size={32} className={i <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground'} />
                </button>
              ))}
            </div>
            <textarea value={reviewComment} onChange={e => setReviewComment(e.target.value)} placeholder="Share your experience with this seller..." rows={4} className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none" />
            <button onClick={handleSubmitReview} className="w-full btn-primary">
              <CheckCircle2 size={16} className="inline mr-2" />Submit Review
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}
