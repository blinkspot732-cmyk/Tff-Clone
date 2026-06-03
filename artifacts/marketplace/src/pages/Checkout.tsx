import { useState, useEffect, useCallback } from 'react';
import { useParams, useLocation } from 'wouter';
import { ArrowLeft, Shield, AlertCircle, Loader2, CheckCircle2, Package } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getProduct } from '@/services/products';
import { createOrder, capturePayment } from '@/services/orders';
import { useAuth } from '@/contexts/AuthContext';
import { formatPrice } from '@/lib/supabase';
import type { Product } from '@/lib/supabase';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

declare const paypal: {
  Buttons: (opts: Record<string, unknown>) => { render: (el: string | HTMLElement) => Promise<void> };
};

const PAYPAL_CLIENT_ID = import.meta.env.VITE_PAYPAL_CLIENT_ID as string;

function loadPayPalSDK(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.getElementById('paypal-sdk')) { resolve(); return; }
    const script = document.createElement('script');
    script.id = 'paypal-sdk';
    script.src = `https://www.paypal.com/sdk/js?client-id=${PAYPAL_CLIENT_ID}&currency=USD&intent=capture`;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('PayPal SDK failed to load'));
    document.head.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { id: productId } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [paypalReady, setPaypalReady] = useState(false);
  const [orderStatus, setOrderStatus] = useState<'idle' | 'creating' | 'paying' | 'success' | 'failed'>('idle');
  const [orderId, setOrderId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [shipping, setShipping] = useState({ name: '', address: '', city: '', state: '', zip: '', country: 'US' });
  const [step, setStep] = useState<'shipping' | 'payment'>('shipping');

  useEffect(() => {
    if (!productId) return;
    getProduct(productId).then(p => { setProduct(p); setLoading(false); });
  }, [productId]);

  const renderPayPalButtons = useCallback(async () => {
    if (!product || !paypalReady) return;

    const container = document.getElementById('paypal-button-container');
    if (!container || container.innerHTML !== '') return;

    try {
      const amountUsd = ((product.price_cents * quantity) / 100).toFixed(2);

      paypal.Buttons({
        style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'pay' },

        createOrder: async () => {
          setOrderStatus('creating');
          const result = await createOrder(productId!, quantity, shipping);
          if (!result.success || !result.paypal_order_id) {
            toast.error(result.error ?? 'Could not create order');
            setOrderStatus('failed');
            throw new Error(result.error ?? 'Order creation failed');
          }
          setOrderId(result.order_id ?? null);
          return result.paypal_order_id;
        },

        onApprove: async (data: { orderID: string }) => {
          setOrderStatus('paying');
          if (!orderId) return;
          const result = await capturePayment(data.orderID, orderId);
          if (result.success) {
            setOrderStatus('success');
            toast.success('Payment successful! Your order has been placed.');
          } else {
            setOrderStatus('failed');
            toast.error(result.error ?? 'Payment failed');
          }
        },

        onError: (err: unknown) => {
          console.error('PayPal error:', err);
          setOrderStatus('failed');
          toast.error('Payment was cancelled or failed. Please try again.');
        },

        onCancel: () => {
          setOrderStatus('idle');
          toast.info('Payment cancelled');
        },
      }).render('#paypal-button-container');
    } catch (e) {
      toast.error('Could not load payment buttons');
    }
  }, [product, paypalReady, quantity, shipping, orderId, productId]);

  const goToPayment = async () => {
    if (!shipping.name || !shipping.address || !shipping.city) {
      toast.error('Please fill in shipping details');
      return;
    }
    try {
      await loadPayPalSDK();
      setPaypalReady(true);
      setStep('payment');
    } catch { toast.error('Could not load payment system'); }
  };

  useEffect(() => {
    if (step === 'payment' && paypalReady) renderPayPalButtons();
  }, [step, paypalReady, renderPayPalButtons]);

  if (!user) { setLocation('/login'); return null; }
  if (loading) return <Layout><div className="p-8 flex justify-center"><Loader2 className="animate-spin text-primary" size={32} /></div></Layout>;
  if (!product) return <Layout><div className="p-8 text-center text-muted-foreground">Product not found</div></Layout>;
  if (product.seller_id === user.id) return <Layout><div className="p-8 text-center text-muted-foreground">You cannot order your own product</div></Layout>;

  const totalCents = product.price_cents * quantity;
  const feeCents = Math.round(totalCents * 0.1);

  if (orderStatus === 'success') {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] px-8 text-center">
          <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mb-4">
            <CheckCircle2 size={40} className="text-emerald-500" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Order Placed!</h2>
          <p className="text-muted-foreground mb-6">Your payment was successful. The seller will process your order shortly.</p>
          <button onClick={() => setLocation('/orders')} className="w-full max-w-sm btn-primary flex items-center justify-center gap-2">
            <Package size={16} />View My Orders
          </button>
          <button onClick={() => setLocation('/')} className="mt-3 text-sm text-muted-foreground hover:text-foreground">Continue Shopping</button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => step === 'payment' ? setStep('shipping') : setLocation(`/product/${productId}`)} className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground">Checkout</h1>
      </div>

      <div className="px-4 py-4 space-y-5 pb-32">
        {/* Product summary */}
        <div className="bg-white dark:bg-card rounded-2xl border border-border p-4 flex gap-3">
          {product.product_images?.[0] && (
            <img src={product.product_images[0].url} alt="" className="w-16 h-16 rounded-xl object-cover flex-shrink-0" />
          )}
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-foreground text-sm">{product.title}</p>
            <p className="text-primary font-bold">{formatPrice(product.price_cents, product.currency)}</p>
            <div className="flex items-center gap-3 mt-2">
              <span className="text-xs text-muted-foreground">Qty:</span>
              <div className="flex items-center gap-2">
                <button onClick={() => setQuantity(q => Math.max(1, q - 1))} className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-sm font-bold">-</button>
                <span className="text-sm font-semibold text-foreground">{quantity}</span>
                <button onClick={() => setQuantity(q => Math.min(product.stock, q + 1))} className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-sm font-bold">+</button>
              </div>
            </div>
          </div>
        </div>

        {/* Step: Shipping */}
        {step === 'shipping' && (
          <section className="space-y-3">
            <h3 className="font-bold text-foreground">Shipping Details</h3>
            {[
              { key: 'name', label: 'Full Name', placeholder: 'John Doe' },
              { key: 'address', label: 'Street Address', placeholder: '123 Main St' },
              { key: 'city', label: 'City', placeholder: 'New York' },
              { key: 'state', label: 'State / Province', placeholder: 'NY' },
              { key: 'zip', label: 'ZIP / Postal Code', placeholder: '10001' },
            ].map(({ key, label, placeholder }) => (
              <div key={key}>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
                <input
                  value={shipping[key as keyof typeof shipping]}
                  onChange={e => setShipping(s => ({ ...s, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className="w-full px-4 py-3 rounded-xl border border-input bg-secondary/40 text-foreground placeholder:text-muted-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            ))}
          </section>
        )}

        {/* Step: Payment */}
        {step === 'payment' && (
          <section className="space-y-4">
            <h3 className="font-bold text-foreground">Payment</h3>
            <div className="bg-secondary/40 rounded-2xl p-4 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Subtotal ({quantity}x)</span><span className="font-medium">${(totalCents/100).toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Platform fee (10%)</span><span className="font-medium">${(feeCents/100).toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-border pt-2"><span className="font-bold text-foreground">Total</span><span className="font-bold text-primary">${(totalCents/100).toFixed(2)}</span></div>
            </div>

            {(orderStatus === 'creating' || orderStatus === 'paying') && (
              <div className="flex items-center justify-center gap-2 py-4">
                <Loader2 className="animate-spin text-primary" size={20} />
                <span className="text-sm text-muted-foreground">{orderStatus === 'creating' ? 'Creating order...' : 'Processing payment...'}</span>
              </div>
            )}

            <div id="paypal-button-container" className={cn(orderStatus === 'creating' || orderStatus === 'paying' ? 'opacity-50 pointer-events-none' : '')} />

            <div className="flex items-center gap-2 text-xs text-muted-foreground justify-center">
              <Shield size={12} className="text-emerald-500" />
              <span>Secured by PayPal. Your payment info is never stored.</span>
            </div>

            {orderStatus === 'failed' && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                <AlertCircle size={16} /><span>Payment failed. Please try again.</span>
              </div>
            )}
          </section>
        )}
      </div>

      {/* CTA Bar */}
      {step === 'shipping' && (
        <div className="fixed bottom-16 md:bottom-4 left-0 right-0 md:left-64 px-4 py-3 bg-background/90 backdrop-blur-md border-t border-border">
          <button onClick={goToPayment} className="w-full btn-primary flex items-center justify-center gap-2 text-base font-semibold py-4">
            Continue to Payment · ${(totalCents/100).toFixed(2)}
          </button>
        </div>
      )}
    </Layout>
  );
}
