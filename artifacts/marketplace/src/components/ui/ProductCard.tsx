import { useState } from 'react';
import { Heart, MapPin, Star } from 'lucide-react';
import { Link } from 'wouter';
import { cn } from '@/lib/utils';
import { VerifiedBadge } from './VerifiedBadge';
import { toggleFavorite } from '@/services/products';
import { avatarUrl } from '@/services/users';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import type { Product } from '@/lib/supabase';
import { useCurrency } from '@/contexts/CurrencyContext';

interface ProductCardProps {
  product: Product;
  onFavoriteChange?: (productId: string, favorited: boolean) => void;
}

export function ProductCard({ product, onFavoriteChange }: ProductCardProps) {
  const { user } = useAuth();
  const { format: formatC } = useCurrency();
  const [favorited, setFavorited] = useState(product.is_favorited ?? false);
  const [likeCount, setLikeCount] = useState(product.favorite_count ?? 0);
  const [toggling, setToggling] = useState(false);

  const images = (product.product_images ?? []).sort((a, b) => a.sort_order - b.sort_order);
  const imageUrl = images[0]?.url;
  const seller = product.profiles;
  const hasDiscount = product.original_price_cents != null && product.original_price_cents > product.price_cents;

  const handleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) { toast.error('Sign in to save products'); return; }
    if (toggling) return;
    setToggling(true);
    try {
      const newState = await toggleFavorite(product.id);
      setFavorited(newState);
      setLikeCount(prev => prev + (newState ? 1 : -1));
      onFavoriteChange?.(product.id, newState);
    } catch {
      toast.error('Could not update favorite');
    } finally {
      setToggling(false);
    }
  };

  return (
    <Link href={`/product/${product.id}`}>
      <div
        data-testid={`card-product-${product.id}`}
        className="group relative bg-white dark:bg-card rounded-2xl overflow-hidden shadow-sm border border-border hover:shadow-md hover:border-pink-200 transition-all duration-200 cursor-pointer active:scale-[0.98]"
      >
        {/* Image */}
        <div className="relative aspect-square overflow-hidden bg-secondary">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={product.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-secondary">
              <span className="text-muted-foreground text-xs">No image</span>
            </div>
          )}
          <button
            onClick={handleFavorite}
            data-testid={`button-favorite-${product.id}`}
            className={cn(
              'absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-sm transition-all duration-200 active:scale-90',
              favorited ? 'bg-pink-500 text-white' : 'bg-white/90 text-gray-400 hover:text-pink-500',
            )}
          >
            <Heart size={14} fill={favorited ? 'currentColor' : 'none'} strokeWidth={2} />
          </button>
          {product.is_negotiable && (
            <span className="absolute bottom-2 left-2 text-[10px] font-semibold bg-pink-500/90 text-white px-2 py-0.5 rounded-full">
              Negotiable
            </span>
          )}
          {likeCount > 0 && (
            <span className="absolute bottom-2 right-2 text-[10px] font-semibold bg-black/40 text-white px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
              <Heart size={9} fill="white" /> {likeCount}
            </span>
          )}
        </div>

        {/* Info */}
        <div className="p-2.5 space-y-1.5">
          <h3 className="text-sm font-medium text-foreground line-clamp-2 leading-snug">{product.title}</h3>

          <div className="flex items-baseline gap-1.5">
            <span className="text-sm font-bold text-primary">
              {formatC(product.price_cents)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-muted-foreground line-through">
                {formatC(product.original_price_cents!)}
              </span>
            )}
          </div>

          {seller && (
            <div className="flex items-center gap-1.5">
              <img
                src={avatarUrl(seller, 32)}
                alt={seller.display_name}
                className="w-5 h-5 rounded-full object-cover flex-shrink-0"
              />
              <span className="text-xs text-muted-foreground truncate">{seller.display_name ?? seller.handle}</span>
              {seller.verified && <VerifiedBadge size="sm" />}
            </div>
          )}

          <div className="flex items-center justify-between">
            {seller?.rating && seller.rating > 0 ? (
              <div className="flex items-center gap-1">
                <Star size={11} className="text-amber-400 fill-amber-400" />
                <span className="text-[11px] text-muted-foreground">{seller.rating.toFixed(1)}</span>
              </div>
            ) : <span />}
            {product.location && (
              <div className="flex items-center gap-0.5 text-[11px] text-muted-foreground">
                <MapPin size={10} />
                <span className="truncate max-w-[80px]">{product.location}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
