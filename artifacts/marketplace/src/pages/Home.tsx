import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation } from 'wouter';
import { Search, Bell, ShoppingCart, Star, Home as HomeIcon, Shirt, Heart, Monitor, Layers, MoreHorizontal } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { ProductCard } from '@/components/ui/ProductCard';
import { SkeletonCard } from '@/components/ui/SkeletonCard';
import { getProducts, getFeaturedProducts } from '@/services/products';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from 'wouter';
import type { Product } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { CurrencyPicker } from '@/components/CurrencyPicker';

const CATEGORIES = [
  { id: 'popular', label: 'Popular', icon: Star },
  { id: 'women', label: 'Women', icon: Shirt },
  { id: 'men', label: 'Men', icon: Shirt },
  { id: 'home', label: 'Home', icon: HomeIcon },
  { id: 'beauty', label: 'Beauty', icon: Heart },
  { id: 'electronics', label: 'Electronics', icon: Monitor },
  { id: 'all', label: 'All', icon: Layers },
];

export default function HomePage() {
  const [, setLocation] = useLocation();
  const { profile } = useAuth();
  const [featured, setFeatured] = useState<Product[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const loaderRef = useRef<HTMLDivElement>(null);
  const LIMIT = 20;

  const loadFeatured = async () => {
    try { setFeatured(await getFeaturedProducts()); } catch { /* ignore */ }
  };

  const loadProducts = useCallback(async (reset = false) => {
    const off = reset ? 0 : offset;
    if (!reset && loadingMore) return;
    if (reset) setLoading(true); else setLoadingMore(true);
    try {
      const data = await getProducts({ limit: LIMIT, offset: off });
      if (reset) { setProducts(data); setOffset(LIMIT); }
      else { setProducts(p => [...p, ...data]); setOffset(o => o + LIMIT); }
      setHasMore(data.length === LIMIT);
    } catch { /* fallback from offline cache */ }
    finally { setLoading(false); setLoadingMore(false); }
  }, [offset, loadingMore]);

  useEffect(() => { loadFeatured(); loadProducts(true); }, []);

  // Infinite scroll observer
  useEffect(() => {
    const el = loaderRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(entries => { if (entries[0].isIntersecting && hasMore && !loadingMore) loadProducts(); }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loadingMore, loadProducts]);

  return (
    <Layout>
      {/* Header */}
      <header className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 pt-3 pb-3">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shadow-sm shadow-primary/30">
              <ShoppingCart size={16} className="text-white" />
            </div>
            <span className="text-lg font-bold text-foreground font-['Poppins']">Marketplace</span>
          </div>
          <div className="flex items-center gap-2">
            <CurrencyPicker compact />
            <Link href="/notifications">
              <button data-testid="button-notifications" className="relative w-9 h-9 rounded-xl bg-secondary flex items-center justify-center hover:bg-secondary/80 transition-colors">
                <Bell size={18} className="text-foreground" />
              </button>
            </Link>
            {profile?.avatar_url ? (
              <Link href="/profile">
                <img src={profile.avatar_url} alt="Profile" className="w-9 h-9 rounded-xl object-cover ring-2 ring-primary/20 cursor-pointer" />
              </Link>
            ) : null}
          </div>
        </div>

        {/* Search Bar */}
        <button
          onClick={() => setLocation('/search')}
          data-testid="button-search-bar"
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-secondary border border-border text-muted-foreground hover:bg-secondary/80 transition-colors"
        >
          <Search size={16} />
          <span className="text-sm">Search for products, brands and more...</span>
          <div className="ml-auto w-8 h-8 rounded-xl bg-primary flex items-center justify-center flex-shrink-0">
            <MoreHorizontal size={14} className="text-white" />
          </div>
        </button>
      </header>

      <div className="px-4 py-4 space-y-6">
        {/* Categories */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-foreground">Shortcuts</h2>
            <Link href="/search" className="text-xs font-semibold text-primary hover:opacity-80">See all</Link>
          </div>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {CATEGORIES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                data-testid={`category-${id}`}
                onClick={() => setActiveCategory(id)}
                className={cn(
                  'flex flex-col items-center gap-1.5 flex-shrink-0 w-16 transition-all active:scale-95',
                )}
              >
                <div className={cn(
                  'w-14 h-14 rounded-full flex items-center justify-center border-2 transition-all',
                  activeCategory === id
                    ? 'bg-primary border-primary shadow-md shadow-primary/30'
                    : 'bg-secondary border-border hover:border-primary/30',
                )}>
                  <Icon size={22} className={activeCategory === id ? 'text-white' : 'text-primary'} strokeWidth={1.8} />
                </div>
                <span className="text-xs text-muted-foreground font-medium">{label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Featured Products */}
        {featured.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-foreground">Featured Products</h2>
              <Link href="/search" className="text-xs font-semibold text-primary hover:opacity-80">See all</Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {featured.map(product => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        )}

        {/* All Products */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-foreground">
              {activeCategory === 'all' ? 'Latest Products' : `${CATEGORIES.find(c => c.id === activeCategory)?.label}`}
            </h2>
          </div>
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
                <ShoppingCart size={28} className="text-muted-foreground" />
              </div>
              <p className="font-semibold text-foreground mb-1">No products yet</p>
              <p className="text-sm text-muted-foreground mb-4">Be the first to list something</p>
              <Link href="/post"><button className="btn-primary">Post a Product</button></Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {products.map(product => <ProductCard key={product.id} product={product} />)}
              </div>
              {loadingMore && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-3">
                  {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} />)}
                </div>
              )}
              <div ref={loaderRef} className="h-4" />
            </>
          )}
        </section>
      </div>
    </Layout>
  );
}
