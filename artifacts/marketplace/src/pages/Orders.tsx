import { useState, useEffect, useRef } from 'react';
import { useLocation, Link } from 'wouter';
import { ArrowLeft, Package, Clock, CheckCircle2, XCircle, Truck, ShoppingBag, Circle, Star } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getBuyerOrders, getSellerOrders, updateOrderStatus, subscribeToOrders, type Order } from '@/services/orders';
import { hasReviewedOrder } from '@/services/reviews';
import { ReviewModal } from '@/components/ui/ReviewModal';
import { useAuth } from '@/contexts/AuthContext';
import { formatPrice } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { format } from 'date-fns';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  pending: { label: 'Pending', color: 'text-amber-600 bg-amber-50 border-amber-200', icon: Clock },
  awaiting_payment: { label: 'Awaiting Payment', color: 'text-orange-600 bg-orange-50 border-orange-200', icon: Clock },
  paid: { label: 'Paid', color: 'text-emerald-600 bg-emerald-50 border-emerald-200', icon: CheckCircle2 },
  processing: { label: 'Processing', color: 'text-blue-600 bg-blue-50 border-blue-200', icon: Package },
  shipped: { label: 'Shipped', color: 'text-indigo-600 bg-indigo-50 border-indigo-200', icon: Truck },
  delivered: { label: 'Delivered', color: 'text-emerald-600 bg-emerald-50 border-emerald-200', icon: CheckCircle2 },
  cancelled: { label: 'Cancelled', color: 'text-red-600 bg-red-50 border-red-200', icon: XCircle },
  refunded: { label: 'Refunded', color: 'text-gray-600 bg-gray-50 border-gray-200', icon: XCircle },
  disputed: { label: 'Disputed', color: 'text-red-600 bg-red-50 border-red-200', icon: XCircle },
};

const TRACKING_STEPS = ['paid', 'processing', 'shipped', 'delivered'] as const;
const STEP_LABELS: Record<string, string> = {
  paid: 'Payment', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered',
};

function OrderTrackerStepper({ status }: { status: string }) {
  const activeIdx = TRACKING_STEPS.indexOf(status as typeof TRACKING_STEPS[number]);
  if (activeIdx === -1) return null;
  return (
    <div className="flex items-center gap-0 mt-3 mb-1">
      {TRACKING_STEPS.map((step, i) => {
        const done = i <= activeIdx;
        const active = i === activeIdx;
        return (
          <div key={step} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1 flex-shrink-0">
              <div className={cn(
                'w-6 h-6 rounded-full flex items-center justify-center transition-all',
                done ? 'bg-primary' : 'bg-secondary border-2 border-border',
                active && 'ring-2 ring-primary/30',
              )}>
                {done
                  ? <CheckCircle2 size={14} className="text-white" />
                  : <Circle size={8} className="text-muted-foreground" />}
              </div>
              <span className={cn('text-[9px] font-medium leading-none', done ? 'text-primary' : 'text-muted-foreground')}>
                {STEP_LABELS[step]}
              </span>
            </div>
            {i < TRACKING_STEPS.length - 1 && (
              <div className={cn('flex-1 h-0.5 mx-1 mb-3 rounded-full transition-all', i < activeIdx ? 'bg-primary' : 'bg-border')} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function OrderCard({ order, isSeller, onUpdateStatus, onReview }: { order: Order; isSeller: boolean; onUpdateStatus: (id: string, status: string, tracking?: string) => void; onReview?: (order: Order) => void }) {
  const config = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.pending;
  const StatusIcon = config.icon;
  const productImg = (order.product as { product_images?: { url: string }[] })?.product_images?.[0]?.url;
  const trackingRef = useRef<HTMLInputElement>(null);
  const showTracker = ['paid', 'processing', 'shipped', 'delivered'].includes(order.status);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);

  useEffect(() => {
    if (!isSeller && order.status === 'delivered') {
      hasReviewedOrder(order.id).then(setAlreadyReviewed);
    }
  }, [order.id, order.status, isSeller]);

  return (
    <div className="bg-white dark:bg-card rounded-2xl border border-border p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 bg-secondary border border-border">
          {productImg
            ? <img src={productImg} alt="" className="w-full h-full object-cover" />
            : <ShoppingBag size={24} className="text-muted-foreground m-auto mt-3" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground text-sm truncate">{(order.product as { title?: string })?.title ?? 'Product'}</p>
          <p className="text-xs text-muted-foreground">Qty: {order.quantity} · {formatPrice(order.amount_cents, order.currency)}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{format(new Date(order.created_at), 'MMM d, yyyy')}</p>
        </div>
        <span className={cn('text-xs font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1 flex-shrink-0', config.color)}>
          <StatusIcon size={10} />{config.label}
        </span>
      </div>

      {showTracker && <OrderTrackerStepper status={order.status} />}

      {order.tracking_number && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-secondary/50 text-xs">
          <Truck size={12} className="text-primary" />
          <span className="text-muted-foreground">Tracking: </span>
          <span className="font-mono font-medium text-foreground">{order.tracking_number}</span>
        </div>
      )}

      {isSeller && order.status === 'paid' && (
        <div className="flex gap-2">
          <input
            ref={trackingRef}
            placeholder="Tracking number (optional)"
            className="flex-1 px-3 py-2 rounded-xl border border-input bg-secondary/40 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <button
            onClick={() => onUpdateStatus(order.id, 'shipped', trackingRef.current?.value || undefined)}
            className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold whitespace-nowrap"
          >
            Mark Shipped
          </button>
        </div>
      )}

      {isSeller && order.status === 'shipped' && (
        <button onClick={() => onUpdateStatus(order.id, 'delivered')} className="w-full py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-semibold">
          Mark Delivered
        </button>
      )}

      {!isSeller && order.status === 'delivered' && (
        alreadyReviewed ? (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-xs text-emerald-600 font-medium">
            <CheckCircle2 size={12} />Review submitted — thank you!
          </div>
        ) : (
          <button
            onClick={() => onReview?.(order)}
            className="w-full py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Star size={14} className="fill-amber-500 text-amber-500" />Leave a Review
          </button>
        )
      )}

      <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border">
        <span>{isSeller ? `Buyer: @${(order.buyer as { handle?: string })?.handle ?? '—'}` : `Seller: @${(order.seller as { handle?: string })?.handle ?? '—'}`}</span>
        {isSeller && order.status === 'paid' && (
          <span className="font-semibold text-emerald-600">+${(order.seller_payout_cents / 100).toFixed(2)} to wallet</span>
        )}
      </div>
    </div>
  );
}

type Tab = 'buying' | 'selling';

export default function OrdersPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('buying');
  const [buyerOrders, setBuyerOrders] = useState<Order[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewOrder, setReviewOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!user) { setLocation('/login'); return; }
    Promise.all([getBuyerOrders(), getSellerOrders()]).then(([b, s]) => {
      setBuyerOrders(b);
      setSellerOrders(s);
      setLoading(false);
    });

    const unsub = subscribeToOrders(user.id, (updated) => {
      setBuyerOrders(prev => prev.map(o => o.id === updated.id ? { ...o, ...updated } : o));
      setSellerOrders(prev => prev.map(o => o.id === updated.id ? { ...o, ...updated } : o));
      const config = STATUS_CONFIG[updated.status];
      if (config) {
        toast.info(`Order status: ${config.label}`, { description: 'Your order has been updated' });
      }
    });

    return () => { unsub(); };
  }, [user]);

  const handleUpdateStatus = async (orderId: string, status: string, tracking?: string) => {
    try {
      await updateOrderStatus(orderId, status, tracking);
      setSellerOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: status as Order['status'], tracking_number: tracking ?? o.tracking_number } : o));
      toast.success(`Order marked as ${status}`);
    } catch { toast.error('Could not update order'); }
  };

  if (!user) return null;
  const currentOrders = tab === 'buying' ? buyerOrders : sellerOrders;

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => setLocation('/')} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground flex-1">Orders</h1>
        <Link href="/wallet">
          <button className="text-xs font-semibold text-primary">Wallet</button>
        </Link>
      </div>

      <div className="flex border-b border-border">
        {(['buying', 'selling'] as Tab[]).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={cn('flex-1 py-3 text-sm font-medium capitalize transition-all border-b-2', tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground')}>
            {t === 'buying' ? `Buying (${buyerOrders.length})` : `Selling (${sellerOrders.length})`}
          </button>
        ))}
      </div>

      <div className="px-4 py-4 space-y-3">
        {loading ? (
          <div className="space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-36 rounded-2xl bg-secondary animate-pulse" />)}</div>
        ) : currentOrders.length === 0 ? (
          <div className="text-center py-20">
            <Package size={48} className="text-muted-foreground mx-auto mb-3" />
            <p className="font-semibold text-foreground">No orders yet</p>
            <p className="text-sm text-muted-foreground mt-1">{tab === 'buying' ? 'Browse products to place your first order' : 'Orders from buyers will appear here'}</p>
            {tab === 'buying' && <Link href="/"><button className="mt-4 px-6 py-3 rounded-xl bg-primary text-white text-sm font-semibold">Browse Products</button></Link>}
          </div>
        ) : (
          currentOrders.map(order => (
            <OrderCard
              key={order.id}
              order={order}
              isSeller={tab === 'selling'}
              onUpdateStatus={handleUpdateStatus}
              onReview={setReviewOrder}
            />
          ))
        )}
      </div>

      {reviewOrder && (
        <ReviewModal
          sellerId={(reviewOrder.seller as { id?: string })?.id ?? reviewOrder.seller_id}
          sellerName={(reviewOrder.seller as { display_name?: string; handle?: string })?.display_name ?? (reviewOrder.seller as { handle?: string })?.handle ?? 'Seller'}
          sellerAvatar={(reviewOrder.seller as { avatar_url?: string })?.avatar_url}
          productTitle={(reviewOrder.product as { title?: string })?.title}
          orderId={reviewOrder.id}
          onClose={() => setReviewOrder(null)}
          onSubmitted={() => {
            setBuyerOrders(prev => prev.map(o => o.id === reviewOrder.id ? { ...o, _reviewed: true } as unknown as Order : o));
            setReviewOrder(null);
          }}
        />
      )}
    </Layout>
  );
}
