import { useState } from 'react';
import { Star, X, CheckCircle2, Loader2, ThumbsUp } from 'lucide-react';
import { createReviewForOrder } from '@/services/reviews';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface ReviewModalProps {
  sellerId: string;
  sellerName: string;
  sellerAvatar?: string;
  productId?: string;
  productTitle?: string;
  orderId: string;
  onClose: () => void;
  onSubmitted: () => void;
}

const RATING_LABELS = ['', 'Terrible', 'Bad', 'Okay', 'Good', 'Excellent'];

const QUICK_TAGS = [
  ['Fast shipping', 'As described', 'Great quality', 'Good packaging'],
  ['Slow delivery', 'Not as described', 'Poor quality', 'Bad packaging'],
  ['Excellent seller', 'Very helpful', 'Good communication', 'Would buy again'],
  ['Slow replies', 'Rude seller', 'Item damaged', 'Not recommended'],
];

export function ReviewModal({ sellerId, sellerName, sellerAvatar, productTitle, orderId, onClose, onSubmitted }: ReviewModalProps) {
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [body, setBody] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const tagRow = rating >= 4 ? 0 : rating === 3 ? 2 : rating > 0 ? 1 : -1;
  const availableTags = tagRow >= 0 ? [...QUICK_TAGS[tagRow], ...QUICK_TAGS[tagRow + (rating >= 4 ? 2 : 0)]] : [];

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
  };

  const handleSubmit = async () => {
    if (rating === 0) { toast.error('Please select a star rating'); return; }
    setSubmitting(true);
    try {
      const fullBody = [
        selectedTags.length > 0 ? selectedTags.join(' · ') : '',
        body.trim(),
      ].filter(Boolean).join('\n\n');

      await createReviewForOrder(sellerId, orderId, rating, fullBody);
      setSubmitted(true);
      setTimeout(() => { onSubmitted(); onClose(); }, 2000);
    } catch (e: unknown) {
      toast.error((e as Error).message || 'Could not post review');
    } finally {
      setSubmitting(false);
    }
  };

  const displayRating = hovered || rating;

  if (submitted) {
    return (
      <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-card rounded-3xl p-8 max-w-sm w-full text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center mx-auto">
            <CheckCircle2 size={32} className="text-emerald-500" />
          </div>
          <h3 className="font-bold text-xl text-foreground">Review Posted!</h3>
          <p className="text-sm text-muted-foreground">Your review helps other buyers make better decisions. Thank you!</p>
          <div className="flex justify-center gap-0.5">
            {[1, 2, 3, 4, 5].map(i => (
              <Star key={i} size={20} className={i <= rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground'} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="bg-white dark:bg-card rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-card flex items-center justify-between px-5 pt-5 pb-3 border-b border-border rounded-t-3xl">
          <div>
            <h3 className="font-bold text-foreground text-lg">Leave a Review</h3>
            {productTitle && <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[220px]">{productTitle}</p>}
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0">
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-5 space-y-6">
          {/* Seller info */}
          <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-2xl">
            {sellerAvatar
              ? <img src={sellerAvatar} alt={sellerName} className="w-10 h-10 rounded-full object-cover" />
              : <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">{sellerName[0]?.toUpperCase()}</div>}
            <div>
              <p className="text-sm font-semibold text-foreground">{sellerName}</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <ThumbsUp size={10} />Verified Purchase
              </p>
            </div>
          </div>

          {/* Star rating */}
          <div className="text-center space-y-3">
            <p className="text-sm font-semibold text-foreground">How would you rate your experience?</p>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map(i => (
                <button
                  key={i}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(0)}
                  onClick={() => setRating(i)}
                  className="transition-transform hover:scale-110 active:scale-95"
                >
                  <Star
                    size={38}
                    className={cn(
                      'transition-all duration-150',
                      i <= displayRating
                        ? 'text-amber-400 fill-amber-400'
                        : 'text-border fill-border',
                    )}
                  />
                </button>
              ))}
            </div>
            {displayRating > 0 && (
              <p className={cn('text-sm font-bold transition-all',
                displayRating >= 4 ? 'text-emerald-500' : displayRating === 3 ? 'text-amber-500' : 'text-red-500',
              )}>
                {RATING_LABELS[displayRating]}
              </p>
            )}
          </div>

          {/* Quick tags */}
          {availableTags.length > 0 && rating > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Quick tags</p>
              <div className="flex flex-wrap gap-2">
                {availableTags.map(tag => (
                  <button
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium border transition-all',
                      selectedTags.includes(tag)
                        ? 'bg-primary text-white border-primary'
                        : 'border-border text-muted-foreground hover:border-primary/40',
                    )}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Written review */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Your review <span className="normal-case font-normal">(optional)</span></p>
            <div className="relative">
              <textarea
                value={body}
                onChange={e => setBody(e.target.value)}
                placeholder="Describe your experience with the product and seller..."
                rows={4}
                maxLength={500}
                className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm resize-none"
              />
              <span className="absolute bottom-2 right-3 text-[10px] text-muted-foreground">{body.length}/500</span>
            </div>
          </div>

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={submitting || rating === 0}
            className="w-full py-4 rounded-2xl bg-primary text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
          >
            {submitting
              ? <><Loader2 size={16} className="animate-spin" />Posting…</>
              : <><Star size={16} className="fill-white" />Post Review</>}
          </button>
        </div>
      </div>
    </div>
  );
}
