import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const PAYPAL_CLIENT_ID = Deno.env.get('PAYPAL_CLIENT_ID') ?? '';
const PAYPAL_CLIENT_SECRET = Deno.env.get('PAYPAL_CLIENT_SECRET') ?? '';
const PAYPAL_BASE = 'https://api-m.paypal.com';

async function getPayPalToken(): Promise<string> {
  const res = await fetch(`${PAYPAL_BASE}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${btoa(`${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const data = await res.json();
  return data.access_token;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const authHeader = req.headers.get('Authorization') ?? '';
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { paypal_order_id, order_id } = await req.json();

    // Verify order belongs to user
    const { data: order } = await supabase.from('orders').select('*').eq('id', order_id).eq('buyer_id', user.id).single();
    if (!order) return new Response(JSON.stringify({ error: 'Order not found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // Update payment retry count
    await supabase.from('order_payments').update({ retry_count: order.retry_count + 1, last_attempted_at: new Date().toISOString() }).eq('order_id', order_id);

    const token = await getPayPalToken();

    // Capture payment
    const captureRes = await fetch(`${PAYPAL_BASE}/v2/checkout/orders/${paypal_order_id}/capture`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'PayPal-Request-Id': `${order_id}-${Date.now()}` },
      body: '{}',
    });

    const captureData = await captureRes.json();
    const captureStatus = captureData.status;
    const captureId = captureData.purchase_units?.[0]?.payments?.captures?.[0]?.id;

    if (captureStatus === 'COMPLETED') {
      // Update order to paid
      await supabase.from('orders').update({
        status: 'paid',
        paypal_capture_id: captureId,
        updated_at: new Date().toISOString(),
      }).eq('id', order_id);

      // Update payment record
      await supabase.from('order_payments').update({
        status: 'paid',
        completed_at: new Date().toISOString(),
        raw_response: captureData,
      }).eq('order_id', order_id);

      // Credit seller wallet (10% deducted via DB function)
      await supabase.rpc('credit_seller_on_order', { p_order_id: order_id });

      // Notify buyer and seller
      await Promise.all([
        supabase.from('notifications').insert({
          user_id: order.buyer_id,
          kind: 'order_paid',
          title: 'Payment Successful',
          body: 'Your order has been placed. The seller will process it shortly.',
          link: `/orders/${order_id}`,
        }),
        supabase.from('notifications').insert({
          user_id: order.seller_id,
          kind: 'new_order',
          title: 'New Order Received',
          body: 'You have a new paid order. Check your orders to process it.',
          link: `/orders/${order_id}`,
        }),
      ]);

      return new Response(JSON.stringify({ success: true, status: 'paid', order_id, capture_id: captureId }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } else {
      await supabase.from('order_payments').update({ status: 'failed', raw_response: captureData }).eq('order_id', order_id);
      return new Response(JSON.stringify({ success: false, status: captureStatus, message: 'Payment not completed' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
