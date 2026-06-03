import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Search as SearchIcon, X, TrendingUp, Clock, User, Package } from 'lucide-react';
import { useLocation } from 'wouter';
import { Layout } from '@/components/layout/Layout';
import { ProductCard } from '@/components/ui/ProductCard';
import { SkeletonCard } from '@/components/ui/SkeletonCard';
import { searchProducts } from '@/services/products';
import { searchUsers, avatarUrl } from '@/services/users';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import type { Product, Profile } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { Link } from 'wouter';

const TRENDING = ['Handbags', 'Sneakers', 'Electronics', 'Vintage', 'Dresses', 'Watches'];

export default function SearchPage() {
  const [, setLocation] = useLocation();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'products' | 'sellers'>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [sellers, setSellers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => JSON.parse(localStorage.getItem('recent-searches') ?? '[]'));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (!query.trim()) { setProducts([]); setSellers([]); return; }
    const t = setTimeout(() => doSearch(query), 400);
    return () => clearTimeout(t);
  }, [query]);

  const doSearch = async (q: string) => {
    setLoading(true);
    try {
      const [p, s] = await Promise.all([searchProducts(q), searchUsers(q)]);
      setProducts(p);
      setSellers(s);
      const updated = [q, ...recent.filter(r => r !== q)].slice(0, 8);
      setRecent(updated);
      localStorage.setItem('recent-searches', JSON.stringify(updated));
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const clearRecent = () => { setRecent([]); localStorage.removeItem('recent-searches'); };

  return (
    <Layout>
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation('/')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
            <ArrowLeft size={18} />
          </button>
          <div className="flex-1 relative">
            <SearchIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={e => setQuery(e.target.value)}
              data-testid="input-search"
              placeholder="Search products, sellers..."
              className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-input bg-secondary/60 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 text-sm"
            />
            {query && (
              <button onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {query && (
          <div className="flex gap-1 mt-3">
            {(['products', 'sellers'] as const).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn('px-4 py-1.5 rounded-full text-sm font-medium transition-colors capitalize',
                  tab === t ? 'bg-primary text-white' : 'bg-secondary text-muted-foreground hover:text-foreground')}
              >
                {t === 'products' ? <Package size={14} className="inline mr-1.5" /> : <User size={14} className="inline mr-1.5" />}
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-4 py-4">
        {!query ? (
          <>
            <section className="mb-6">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp size={16} className="text-primary" />
                <h3 className="text-sm font-bold text-foreground">Trending Searches</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {TRENDING.map(t => (
                  <button key={t} onClick={() => setQuery(t)} className="px-3 py-1.5 rounded-full bg-secondary border border-border text-sm text-foreground hover:border-primary/40 hover:bg-primary/5 transition-all">
                    {t}
                  </button>
                ))}
              </div>
            </section>

            {recent.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Clock size={16} className="text-muted-foreground" />
                    <h3 className="text-sm font-bold text-foreground">Recent Searches</h3>
                  </div>
                  <button onClick={clearRecent} className="text-xs text-destructive font-medium">Clear</button>
                </div>
                <div className="space-y-1">
                  {recent.map(r => (
                    <button key={r} onClick={() => setQuery(r)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-secondary transition-colors text-left">
                      <Clock size={14} className="text-muted-foreground flex-shrink-0" />
                      <span className="text-sm text-foreground">{r}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        ) : tab === 'products' ? (
          products.length === 0 ? (
            <div className="text-center py-16">
              <p className="font-semibold text-foreground">No products found</p>
              <p className="text-sm text-muted-foreground mt-1">Try a different search term</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {products.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          )
        ) : (
          sellers.length === 0 ? (
            <div className="text-center py-16">
              <p className="font-semibold text-foreground">No sellers found</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sellers.map(s => (
                <Link key={s.id} href={`/profile/${s.id}`}>
                  <div className="flex items-center gap-3 p-3 bg-white dark:bg-card rounded-2xl border border-border hover:border-pink-200 transition-all cursor-pointer">
                    <img src={avatarUrl(s, 48)} alt={s.display_name} className="w-12 h-12 rounded-full object-cover" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-foreground text-sm truncate">{s.display_name ?? s.handle}</span>
                        {s.verified && <VerifiedBadge size="sm" />}
                      </div>
                      <span className="text-xs text-muted-foreground">@{s.handle}</span>
                    </div>
                    {s.rating > 0 && (
                      <div className="text-right">
                        <div className="text-xs font-semibold text-amber-500">{s.rating.toFixed(1)}</div>
                        <div className="text-[10px] text-muted-foreground">{s.review_count} reviews</div>
                      </div>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )
        )}
      </div>
    </Layout>
  );
}
