import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import { useCurrency } from '@/contexts/CurrencyContext';
import { CURRENCIES, POPULAR_CURRENCIES } from '@/lib/currency';
import { cn } from '@/lib/utils';

export function CurrencyPicker({ compact = false }: { compact?: boolean }) {
  const { currency, setCurrency } = useCurrency();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const allCodes = Object.keys(CURRENCIES);
  const filtered = search
    ? allCodes.filter(c =>
        c.toLowerCase().includes(search.toLowerCase()) ||
        CURRENCIES[c].name.toLowerCase().includes(search.toLowerCase()) ||
        CURRENCIES[c].symbol.includes(search)
      )
    : allCodes;

  const popular = filtered.filter(c => POPULAR_CURRENCIES.includes(c));
  const rest = filtered.filter(c => !POPULAR_CURRENCIES.includes(c));

  const info = CURRENCIES[currency] ?? CURRENCIES['USD'];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        className={cn(
          'flex items-center gap-1.5 rounded-xl border border-input bg-secondary/60 hover:bg-secondary transition-colors text-foreground font-medium',
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
        )}
      >
        <span className="font-bold text-primary">{info.code}</span>
        <span className="text-muted-foreground">{info.symbol}</span>
        <ChevronDown size={compact ? 12 : 14} className={cn('transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-72 bg-white dark:bg-card rounded-2xl shadow-xl border border-border z-50 overflow-hidden">
          <div className="p-3 border-b border-border">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search currency…"
                autoFocus
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-input bg-secondary/40 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto">
            {!search && (
              <div className="px-3 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">Popular</p>
                {POPULAR_CURRENCIES.map(code => {
                  const c = CURRENCIES[code];
                  if (!c) return null;
                  return (
                    <button key={code} onClick={() => { setCurrency(code); setOpen(false); setSearch(''); }}
                      className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-secondary text-sm text-left transition-colors">
                      <span className="w-8 font-bold text-primary text-xs">{code}</span>
                      <span className="text-muted-foreground w-5 text-center">{c.symbol}</span>
                      <span className="flex-1 text-foreground truncate">{c.name}</span>
                      {currency === code && <Check size={13} className="text-primary flex-shrink-0" />}
                    </button>
                  );
                })}
                {rest.length > 0 && <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1 mt-2">All currencies</p>}
              </div>
            )}

            {(search ? filtered : rest).map(code => {
              const c = CURRENCIES[code];
              if (!c) return null;
              return (
                <button key={code} onClick={() => { setCurrency(code); setOpen(false); setSearch(''); }}
                  className="w-full flex items-center gap-2.5 px-5 py-1.5 hover:bg-secondary text-sm text-left transition-colors">
                  <span className="w-8 font-bold text-primary text-xs">{code}</span>
                  <span className="text-muted-foreground w-5 text-center">{c.symbol}</span>
                  <span className="flex-1 text-foreground truncate">{c.name}</span>
                  {currency === code && <Check size={13} className="text-primary flex-shrink-0" />}
                </button>
              );
            })}

            {filtered.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-6">No currencies found</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
