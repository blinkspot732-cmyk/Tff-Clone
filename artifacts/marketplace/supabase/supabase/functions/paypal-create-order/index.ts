import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const PAYPAL_CLIENT_ID = Deno.env.get('PAYPAL_CLIENT_ID') ?? '';
const PAYPAL_CLIENT_SECRET = Deno.env.get('PAYPAL_CLIENT_SECRET') ?? '';
const PAYPAL_BASE = 'https://api-m.paypal.com'; // live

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

    const { product_id, quantity = 1, shipping } = await req.json();

    // Fetch product
    const { data: product } = await supabase
      .from('products')
      .select('*, profiles!seller_id(id, display_name)')
      .eq('id', product_id)
      .eq('status', 'active')
      .single();

    if (!product) return new Response(JSON.stringify({ error: 'Product not found' }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    if (product.seller_id === user.id) return new Response(JSON.stringify({ error: 'Cannot order your own product' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const amountUsd = ((product.price_cents * quantity) / 100).toFixed(2);
    const platformFee = (product.price_cents * quantity * 0.1 / 100).toFixed(2);
    const sellerPayout = ((product.price_cents * quantity * 0.9) / 100).toFixed(2);

    const token = await getPayPalToken();

    // Create PayPal order
    const orderRes = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: product_id,
          description: product.title.slice(0, 127),
          amount: {
            currency_code: 'USD',
            value: amountUsd,
          },
          custom_id: user.id,
        }],
        application_context: {
          brand_name: 'TYT Marketplace',
          user_action: 'PAY_NOW',
        },
      }),
    });

    const orderData = await orderRes.json();
    if (!orderData.id) return new Response(JSON.stringify({ error: orderData.message ?? 'PayPal error' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // Create order in DB
    const { data: order, error: orderError } = await supabase.from('orders').insert({
      buyer_id: user.id,
      seller_id: product.seller_id,
      product_id,
      quantity,
      amount_cents: product.price_cents * quantity,
      platform_fee_cents: Math.round(product.price_cents * quantity * 0.1),
      seller_payout_cents: Math.round(product.price_cents * quantity * 0.9),
      currency: 'USD',
      status: 'awaiting_payment',
      paypal_order_id: orderData.id,
      shipping_name: shipping?.name,
      shipping_address: shipping?.address,
      shipping_city: shipping?.city,
      shipping_state: shipping?.state,
      shipping_zip: shipping?.zip,
      shipping_country: shipping?.country ?? 'US',
    }).select().single();

    if (orderError) throw orderError;

    // Create payment record
    await supabase.from('order_payments').insert({
      order_id: order.id,
      paypal_order_id: orderData.id,
      status: 'created',
      amount_cents: product.price_cents * quantity,
    });

    return new Response(JSON.stringify({
      success: true,
      paypal_order_id: orderData.id,
      order_id: order.id,
      amount_usd: amountUsd,
      approve_url: orderData.links?.find((l: { rel: string }) => l.rel === 'approve')?.href,
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
