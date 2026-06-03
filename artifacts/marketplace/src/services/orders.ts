import { supabase } from '@/lib/supabase';
import type { Profile, Product } from '@/lib/supabase';

export interface Order {
  id: string;
  buyer_id: string;
  seller_id: string;
  product_id: string;
  quantity: number;
  amount_cents: number;
  platform_fee_cents: number;
  seller_payout_cents: number;
  currency: string;
  status: 'pending' | 'awaiting_payment' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'refunded' | 'disputed';
  paypal_order_id: string | null;
  paypal_capture_id: string | null;
  shipping_name: string | null;
  shipping_address: string | null;
  shipping_city: string | null;
  shipping_state: string | null;
  shipping_zip: string | null;
  shipping_country: string | null;
  notes: string | null;
  tracking_number: string | null;
  created_at: string;
  updated_at: string;
  buyer?: Profile;
  seller?: Profile;
  product?: Product;
}

export interface OrderPayment {
  id: string;
  order_id: string;
  paypal_order_id: string;
  status: 'created' | 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  amount_cents: number;
  retry_count: number;
  last_attempted_at: string | null;
  completed_at: string | null;
}

const ORDER_SELECT = `
  *,
  buyer:profiles!buyer_id(id, handle, display_name, avatar_url, email),
  seller:profiles!seller_id(id, handle, display_name, avatar_url, paypal_email),
  product:products!product_id(id, title, price_cents, currency, product_images(id, url, sort_order))
`;

export async function getBuyerOrders(): Promise<Order[]> {
  const { data } = await supabase.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(50);
  return (data ?? []) as Order[];
}

export async function getSellerOrders(): Promise<Order[]> {
  const { data } = await supabase.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(50);
  return (data ?? []) as Order[];
}

export async function getOrder(id: string): Promise<Order | null> {
  const { data } = await supabase.from('orders').select(ORDER_SELECT).eq('id', id).single();
  return data as Order | null;
}

export async function createOrder(
  productId: string,
  quantity: number,
  shipping: { name: string; address: string; city: string; state: string; zip: string; country: string }
): Promise<{ success: boolean; paypal_order_id?: string; order_id?: string; approve_url?: string; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, error: 'Not signed in' };

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paypal-create-order`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ product_id: productId, quantity, shipping }),
  });
  return res.json();
}

export async function capturePayment(paypalOrderId: string, orderId: string): Promise<{ success: boolean; status?: string; error?: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { success: false, error: 'Not signed in' };

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paypal-capture-order`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ paypal_order_id: paypalOrderId, order_id: orderId }),
  });
  return res.json();
}

export async function updateOrderStatus(orderId: string, status: string, trackingNumber?: string): Promise<void> {
  const updates: Record<string, unknown> = { status, updated_at: new Date().toISOString() };
  if (trackingNumber) updates.tracking_number = trackingNumber;
  await supabase.from('orders').update(updates).eq('id', orderId);
}

export async function getOrderPayment(orderId: string): Promise<OrderPayment | null> {
  const { data } = await supabase.from('order_payments').select('*').eq('order_id', orderId).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data as OrderPayment | null;
}

export async function pollOrderStatus(orderId: string, paypalOrderId: string, maxRetries = 5): Promise<string> {
  for (let i = 0; i < maxRetries; i++) {
    const result = await capturePayment(paypalOrderId, orderId);
    if (result.success) return 'paid';
    if (result.status === 'PAYER_ACTION_REQUIRED') return 'payer_action_required';
    await new Promise(r => setTimeout(r, 2000 * (i + 1)));
  }
  return 'failed';
}

export function subscribeToOrders(userId: string, onUpdate: (order: Order) => void) {
  const channel = supabase
    .channel(`orders:user:${userId}`)
    .on('postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'orders', filter: `buyer_id=eq.${userId}` },
      (payload) => onUpdate(payload.new as Order),
    )
    .on('postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'orders', filter: `seller_id=eq.${userId}` },
      (payload) => onUpdate(payload.new as Order),
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}
