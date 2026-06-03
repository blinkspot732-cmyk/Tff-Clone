import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { ArrowLeft, Wallet, TrendingUp, ArrowDownRight, ArrowUpRight, Plus, Loader2, Zap, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getWallet, getTransactions, initiateTopup, initiateWithdrawal, updatePayPalEmail, type Wallet as WalletType, type WalletTransaction } from '@/services/wallet';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { format } from 'date-fns';

type Tab = 'overview' | 'transactions' | 'withdraw';

const TX_ICONS: Record<string, { icon: React.ComponentType<{size?: number; className?: string}>; color: string }> = {
  topup: { icon: ArrowDownRight, color: 'text-emerald-500 bg-emerald-50' },
  withdrawal: { icon: ArrowUpRight, color: 'text-red-500 bg-red-50' },
  boost: { icon: Zap, color: 'text-amber-500 bg-amber-50' },
  order_credit: { icon: TrendingUp, color: 'text-primary bg-primary/10' },
  fee: { icon: ArrowUpRight, color: 'text-gray-500 bg-gray-50' },
  refund: { icon: ArrowDownRight, color: 'text-emerald-500 bg-emerald-50' },
};

export default function SellerWalletPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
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

  useEffect(() => {
    if (!user) { setLocation('/login'); return; }
    Promise.all([getWallet(), getTransactions()]).then(([w, txs]) => {
      setWallet(w);
      setPaypalEmail(w?.paypal_email ?? '');
      setTransactions(txs);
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
        toast.success(`$${result.net_usd} sent to ${paypalEmail}. Platform fee: $${((amount * 0.1)).toFixed(2)}`);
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

  if (!user) return null;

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
            <p className="text-4xl font-bold">${((wallet?.balance_cents ?? 0) / 100).toFixed(2)}</p>
            <div className="flex gap-4 mt-3 text-sm opacity-80">
              <span>Earned: ${((wallet?.total_earned_cents ?? 0) / 100).toFixed(2)}</span>
              <span>Withdrawn: ${((wallet?.total_withdrawn_cents ?? 0) / 100).toFixed(2)}</span>
            </div>
          </div>

          {/* Quick actions */}
          <div className="flex gap-3 mx-4 mt-4">
            <button onClick={() => setTab('overview')} className={cn('flex-1 py-3 rounded-xl text-sm font-semibold border-2 transition-all flex items-center justify-center gap-1.5', tab === 'overview' ? 'border-primary bg-primary text-white' : 'border-border text-muted-foreground')}>
              <Plus size={14} />Top Up
            </button>
            <button onClick={() => setTab('withdraw')} className={cn('flex-1 py-3 rounded-xl text-sm font-semibold border-2 transition-all flex items-center justify-center gap-1.5', tab === 'withdraw' ? 'border-primary bg-primary text-white' : 'border-border text-muted-foreground')}>
              <ArrowUpRight size={14} />Withdraw
            </button>
            <button onClick={() => setTab('transactions')} className={cn('flex-1 py-3 rounded-xl text-sm font-semibold border-2 transition-all', tab === 'transactions' ? 'border-primary bg-primary text-white' : 'border-border text-muted-foreground')}>
              History
            </button>
          </div>

          <div className="px-4 py-4 space-y-4">
            {/* Top Up */}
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
                  <span>Funds are added instantly after successful payment. Use wallet balance to boost your product listings.</span>
                </div>
              </section>
            )}

            {/* Withdraw */}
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

            {/* Transactions */}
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
                              {positive ? '+' : ''}{(tx.amount_cents / 100).toFixed(2)}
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
