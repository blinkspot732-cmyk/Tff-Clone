import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Wallet, TrendingUp, ArrowDownRight, ArrowUpRight, Plus, Loader2, Zap, AlertCircle, CheckCircle2, Package } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getWallet, getTransactions, initiateTopup, initiateWithdrawal, updatePayPalEmail, getBoostTiers, applyBoost, type Wallet as WalletType, type WalletTransaction, type BoostTier } from '@/services/wallet';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrency } from '@/contexts/CurrencyContext';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { format } from 'date-fns';

type Tab = 'overview' | 'boost' | 'withdraw' | 'transactions';

interface UserProduct { id: string; title: string; is_boosted: boolean; boost_expires_at: string | null; status: string }

const TX_ICONS: Record<string, { icon: React.ComponentType<{size?: number; className?: string}>; color: string }> = {
  topup: { icon: ArrowDownRight, color: 'text-emerald-500 bg-emerald-50' },
  withdrawal: { icon: ArrowUpRight, color: 'text-red-500 bg-red-50' },
  boost: { icon: Zap, color: 'text-amber-500 bg-amber-50' },
  order_credit: { icon: TrendingUp, color: 'text-primary bg-primary/10' },
  fee: { icon: ArrowUpRight, color: 'text-gray-500 bg-gray-50' },
  refund: { icon: ArrowDownRight, color: 'text-emerald-500 bg-emerald-50' },
};

const TIER_COLORS = [
  'from-gray-400 to-gray-500',
  'from-amber-600 to-amber-700',
  'from-slate-400 to-slate-500',
  'from-yellow-400 to-yellow-500',
  'from-violet-500 to-violet-600',
  'from-cyan-400 to-cyan-500',
  'from-rose-500 to-rose-600',
  'from-emerald-500 to-emerald-600',
  'from-orange-500 to-orange-600',
  'from-primary to-pink-600',
];

export default function SellerWalletPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { format: formatC, currency } = useCurrency();
  const [wallet, setWallet] = useState<WalletType | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('overview');

  // Topup
  const [topupAmount, setTopupAmount] = useState('');
  const [topping, setTopping] = useState(false);

  // Withdrawal
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [paypalEmail, setPaypalEmail] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  // Boost
  const [boostTiers, setBoostTiers] = useState<BoostTier[]>([]);
  const [userProducts, setUserProducts] = useState<UserProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<string>('');
  const [selectedTier, setSelectedTier] = useState<BoostTier | null>(null);
  const [boosting, setBoosting] = useState(false);

  useEffect(() => {
    if (!user) { setLocation('/login'); return; }
    Promise.all([
      getWallet(),
      getTransactions(),
      getBoostTiers(),
      supabase.from('products').select('id,title,is_boosted,boost_expires_at,status').eq('seller_id', user.id).neq('status', 'archived').order('created_at', { ascending: false }),
    ]).then(([w, txs, tiers, { data: products }]) => {
      setWallet(w);
      setPaypalEmail(w?.paypal_email ?? '');
      setTransactions(txs);
      setBoostTiers(tiers);
      setUserProducts((products ?? []) as UserProduct[]);
      if (products && products.length > 0) setSelectedProduct(products[0].id);
      setLoading(false);
    });
  }, [user]);

  const handleTopup = async () => {
    const amount = Number(topupAmount);
    if (!amount || amount < 100) { toast.error('Minimum top-up is ₹100'); return; }
    setTopping(true);
    try {
      const result = await initiateTopup(Math.round(amount * 100));
      if (result.success && result.authorization_url) {
        window.location.href = result.authorization_url;
      } else {
        toast.error(result.error ?? 'Could not initiate top-up');
      }
    } catch { toast.error('Top-up failed'); }
    finally { setTopping(false); }
  };

  const handleWithdraw = async () => {
    const amount = Number(withdrawAmount);
    if (!amount || amount < 5) { toast.error('Minimum withdrawal is $5'); return; }
    if (!paypalEmail) { toast.error('Enter your PayPal email'); return; }
    if (!wallet || wallet.balance_cents < amount * 100) { toast.error('Insufficient balance'); return; }
    setWithdrawing(true);
    try {
      if (paypalEmail !== wallet.paypal_email) await updatePayPalEmail(paypalEmail);
      const result = await initiateWithdrawal(Math.round(amount * 100), paypalEmail);
      if (result.success) {
        toast.success(`$${result.net_usd} sent to ${paypalEmail}. Platform fee: $${(amount * 0.1).toFixed(2)}`);
        const [w, txs] = await Promise.all([getWallet(), getTransactions()]);
        setWallet(w);
        setTransactions(txs);
        setWithdrawAmount('');
      } else {
        toast.error(result.error ?? 'Withdrawal failed');
      }
    } catch { toast.error('Withdrawal failed'); }
    finally { setWithdrawing(false); }
  };

  const handleBoost = async () => {
    if (!selectedProduct) { toast.error('Select a product to boost'); return; }
    if (!selectedTier) { toast.error('Select a boost tier'); return; }
    if (!wallet || wallet.balance_cents < selectedTier.price_cents) {
      toast.error(`Insufficient balance. Top up at least ₹${(selectedTier.price_cents / 100).toFixed(0)} more.`);
      return;
    }
    setBoosting(true);
    try {
      const result = await applyBoost(selectedProduct, selectedTier.slug);
      if (result.success) {
        toast.success(`🚀 ${selectedTier.name} applied! Expires ${result.expires_at ? format(new Date(result.expires_at), 'MMM d, h:mm a') : 'soon'}`);
        const [w, txs, { data: products }] = await Promise.all([
          getWallet(),
          getTransactions(),
          supabase.from('products').select('id,title,is_boosted,boost_expires_at,status').eq('seller_id', user!.id).neq('status', 'archived').order('created_at', { ascending: false }),
        ]);
        setWallet(w);
        setTransactions(txs);
        setUserProducts((products ?? []) as UserProduct[]);
        setSelectedTier(null);
      } else {
        toast.error(result.error ?? 'Boost failed');
      }
    } catch { toast.error('Boost failed'); }
    finally { setBoosting(false); }
  };

  if (!user) return null;

  const balanceRupees = (wallet?.balance_cents ?? 0) / 100;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => setLocation('/profile')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground flex-1">Seller Wallet</h1>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="animate-spin text-primary" size={32} /></div>
      ) : (
        <>
          {/* Balance Card */}
          <div className="mx-4 mt-4 bg-gradient-to-br from-primary to-pink-600 rounded-3xl p-5 text-white">
            <div className="flex items-center gap-2 mb-1">
              <Wallet size={16} className="opacity-80" />
              <span className="text-sm opacity-80">Available Balance</span>
            </div>
            <p className="text-4xl font-bold">₹{balanceRupees.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            {currency !== 'INR' && (
              <p className="text-lg font-medium opacity-80 mt-0.5">≈ {formatC(wallet?.balance_cents ?? 0)}</p>
            )}
            <div className="flex gap-4 mt-3 text-sm opacity-80">
              <span>Earned: ₹{((wallet?.total_earned_cents ?? 0) / 100).toLocaleString('en-IN')}</span>
              <span>Withdrawn: ₹{((wallet?.total_withdrawn_cents ?? 0) / 100).toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 mx-4 mt-4 overflow-x-auto pb-0.5">
            {([
              { id: 'overview', label: 'Top Up', icon: Plus },
              { id: 'boost', label: 'Boost', icon: Zap },
              { id: 'withdraw', label: 'Withdraw', icon: ArrowUpRight },
              { id: 'transactions', label: 'History', icon: TrendingUp },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id as Tab)}
                className={cn('flex-shrink-0 py-2.5 px-3 rounded-xl text-sm font-semibold border-2 transition-all flex items-center gap-1.5',
                  tab === id ? 'border-primary bg-primary text-white' : 'border-border text-muted-foreground')}>
                <Icon size={13} />{label}
              </button>
            ))}
          </div>

          <div className="px-4 py-4 space-y-4">
            {/* ─── TOP UP ─── */}
            {tab === 'overview' && (
              <section className="space-y-3">
                <h3 className="font-bold text-foreground">Top Up Wallet</h3>
                <p className="text-sm text-muted-foreground">Add funds via Paystack (UPI, Cards, Net Banking). Use wallet to boost products.</p>
                <div className="grid grid-cols-3 gap-2">
                  {[100, 250, 500, 1000, 2000, 5000].map(amt => (
                    <button key={amt} onClick={() => setTopupAmount(String(amt))}
                      className={cn('py-3 rounded-xl border-2 text-sm font-semibold transition-all',
                        topupAmount === String(amt) ? 'border-primary bg-primary text-white' : 'border-border text-foreground hover:border-primary/40')}>
                      ₹{amt}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">₹</span>
                    <input value={topupAmount} onChange={e => setTopupAmount(e.target.value)} type="number" placeholder="Custom amount"
                      className="w-full pl-7 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                  </div>
                  <button onClick={handleTopup} disabled={topping || !topupAmount}
                    className="px-6 py-3 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-60 flex items-center gap-2">
                    {topping ? <><Loader2 size={14} className="animate-spin" />Wait</> : 'Top Up'}
                  </button>
                </div>
                <div className="flex items-start gap-2 p-3 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs">
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>Funds are added instantly after successful payment. Use your balance to boost listings with 10 tiers from ₹99 to ₹4,999.</span>
                </div>
              </section>
            )}

            {/* ─── BOOST ─── */}
            {tab === 'boost' && (
              <section className="space-y-4">
                <h3 className="font-bold text-foreground">Boost a Listing</h3>
                <p className="text-sm text-muted-foreground">Select a product and a boost tier. Funds are deducted from your wallet instantly.</p>

                {/* Product selector */}
                {userProducts.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground text-sm">
                    <Package size={32} className="mx-auto mb-2 opacity-40" />
                    <p>No active listings to boost.</p>
                    <button onClick={() => setLocation('/post')} className="text-primary text-xs font-semibold mt-1">Post a product →</button>
                  </div>
                ) : (
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Select Product</label>
                    <div className="space-y-2">
                      {userProducts.map(p => {
                        const isBoosted = p.is_boosted && p.boost_expires_at && new Date(p.boost_expires_at) > new Date();
                        return (
                          <button key={p.id} onClick={() => setSelectedProduct(p.id)}
                            className={cn('w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all',
                              selectedProduct === p.id ? 'border-primary bg-primary/5' : 'border-border')}>
                            <div className={cn('w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center',
                              selectedProduct === p.id ? 'border-primary bg-primary' : 'border-border')}>
                              {selectedProduct === p.id && <div className="w-2 h-2 rounded-full bg-white" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{p.title}</p>
                              {isBoosted && p.boost_expires_at && (
                                <p className="text-xs text-amber-600 flex items-center gap-1">
                                  <Zap size={10} />Boosted · expires {format(new Date(p.boost_expires_at), 'MMM d, h:mm a')}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Boost tiers */}
                {userProducts.length > 0 && (
                  <>
                    <div>
                      <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Select Boost Tier</label>
                      <div className="space-y-2">
                        {boostTiers.map((tier, i) => {
                          const canAfford = (wallet?.balance_cents ?? 0) >= tier.price_cents;
                          return (
                            <button key={tier.id} onClick={() => canAfford && setSelectedTier(selectedTier?.id === tier.id ? null : tier)}
                              disabled={!canAfford}
                              className={cn('w-full rounded-2xl border-2 overflow-hidden transition-all text-left',
                                selectedTier?.id === tier.id ? 'border-primary' : canAfford ? 'border-border hover:border-primary/40' : 'border-border opacity-50 cursor-not-allowed')}>
                              <div className={cn('p-3 flex items-center gap-3 bg-gradient-to-r', TIER_COLORS[i % TIER_COLORS.length])}>
                                <Zap size={18} className="text-white flex-shrink-0" />
                                <div className="flex-1">
                                  <div className="flex items-center justify-between">
                                    <p className="font-bold text-white text-sm">{tier.name}</p>
                                    <div className="text-right">
                                      <p className="font-bold text-white text-sm">
                                        {currency !== 'INR'
                                          ? formatC(tier.price_cents)
                                          : `₹${(tier.price_cents / 100).toLocaleString('en-IN')}`}
                                      </p>
                                      {currency !== 'INR' && (
                                        <p className="text-white/70 text-[10px]">₹{(tier.price_cents / 100).toLocaleString('en-IN')} INR</p>
                                      )}
                                    </div>
                                  </div>
                                  <p className="text-white/80 text-xs">{tier.duration_hours >= 24 ? `${tier.duration_hours / 24} day${tier.duration_hours / 24 === 1 ? '' : 's'}` : `${tier.duration_hours}h`} · {tier.badge_label} badge</p>
                                </div>
                              </div>
                              {selectedTier?.id === tier.id && (
                                <div className="px-3 py-2 bg-secondary/30">
                                  <div className="flex flex-wrap gap-1.5">
                                    {tier.features.map((f, fi) => (
                                      <span key={fi} className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">{f}</span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {!canAfford && (
                                <div className="px-3 py-1.5 bg-secondary/20">
                                  <p className="text-xs text-muted-foreground">
                                    Need ₹{((tier.price_cents - (wallet?.balance_cents ?? 0)) / 100).toLocaleString('en-IN')} more
                                    {currency !== 'INR' && ` (≈ ${formatC(tier.price_cents - (wallet?.balance_cents ?? 0))})`}
                                  </p>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {selectedTier && (
                      <div className="bg-primary/5 border-2 border-primary rounded-2xl p-4 space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Boost tier:</span>
                          <span className="font-semibold text-foreground">{selectedTier.name}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Duration:</span>
                          <span className="font-semibold text-foreground">
                            {selectedTier.duration_hours >= 24 ? `${selectedTier.duration_hours / 24} days` : `${selectedTier.duration_hours}h`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm border-t border-border pt-2">
                          <span className="font-semibold text-foreground">Cost (INR):</span>
                          <div className="text-right">
                            <span className="font-bold text-primary">₹{(selectedTier.price_cents / 100).toLocaleString('en-IN')}</span>
                            {currency !== 'INR' && (
                              <p className="text-xs text-muted-foreground">≈ {formatC(selectedTier.price_cents)}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Balance after:</span>
                          <span>₹{((balanceRupees) - selectedTier.price_cents / 100).toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    )}

                    <button onClick={handleBoost} disabled={boosting || !selectedProduct || !selectedTier}
                      className="w-full py-3.5 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-60 flex items-center justify-center gap-2">
                      {boosting ? <><Loader2 size={14} className="animate-spin" />Applying boost...</> : <><Zap size={14} />Apply Boost</>}
                    </button>
                  </>
                )}
              </section>
            )}

            {/* ─── WITHDRAW ─── */}
            {tab === 'withdraw' && (
              <section className="space-y-3">
                <h3 className="font-bold text-foreground">Withdraw to PayPal</h3>
                <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-xs">
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>10% platform fee is deducted from all withdrawals. Minimum withdrawal: $5.</span>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">PayPal Email</label>
                  <input value={paypalEmail} onChange={e => setPaypalEmail(e.target.value)} type="email" placeholder="your@paypal.com"
                    className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Amount (USD)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <input value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)} type="number" placeholder="0.00"
                      className="w-full pl-7 pr-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40" />
                  </div>
                  {withdrawAmount && Number(withdrawAmount) > 0 && (
                    <div className="mt-2 text-xs text-muted-foreground space-y-0.5">
                      <div className="flex justify-between"><span>Platform fee (10%):</span><span>-${(Number(withdrawAmount) * 0.1).toFixed(2)}</span></div>
                      <div className="flex justify-between font-semibold text-foreground"><span>You receive:</span><span>${(Number(withdrawAmount) * 0.9).toFixed(2)}</span></div>
                    </div>
                  )}
                </div>
                <button onClick={handleWithdraw} disabled={withdrawing || !withdrawAmount || !paypalEmail}
                  className="w-full py-3.5 rounded-xl bg-primary text-white text-sm font-semibold disabled:opacity-60 flex items-center justify-center gap-2">
                  {withdrawing ? <><Loader2 size={14} className="animate-spin" />Processing...</> : <>Withdraw to PayPal</>}
                </button>
              </section>
            )}

            {/* ─── TRANSACTIONS ─── */}
            {tab === 'transactions' && (
              <section>
                <h3 className="font-bold text-foreground mb-3">Transaction History</h3>
                {transactions.length === 0 ? (
                  <div className="text-center py-10 text-muted-foreground text-sm">No transactions yet</div>
                ) : (
                  <div className="space-y-2">
                    {transactions.map(tx => {
                      const { icon: TxIcon, color } = TX_ICONS[tx.type] ?? { icon: TrendingUp, color: 'text-muted-foreground bg-secondary' };
                      const positive = tx.amount_cents > 0;
                      return (
                        <div key={tx.id} className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-card border border-border">
                          <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0', color.split(' ').slice(1).join(' '))}>
                            <TxIcon size={16} className={color.split(' ')[0]} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{tx.description ?? tx.type}</p>
                            <p className="text-xs text-muted-foreground">{format(new Date(tx.created_at), 'MMM d, h:mm a')}</p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className={cn('text-sm font-bold', positive ? 'text-emerald-600' : 'text-red-600')}>
                              {positive ? '+' : ''}₹{Math.abs(tx.amount_cents / 100).toLocaleString('en-IN')}
                            </p>
                            <div className={cn('text-xs flex items-center justify-end gap-0.5',
                              tx.status === 'completed' ? 'text-emerald-500' : tx.status === 'failed' ? 'text-red-500' : 'text-amber-500')}>
                              {tx.status === 'completed' && <CheckCircle2 size={10} />}
                              <span>{tx.status}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </Layout>
  );
}
