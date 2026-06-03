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

    const { amount_cents, paypal_email } = await req.json();

    if (!amount_cents || amount_cents < 100) {
      return new Response(JSON.stringify({ error: 'Minimum withdrawal is $1' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const feeCents = Math.round(amount_cents * 0.1);
    const netCents = amount_cents - feeCents;
    const netUsd = (netCents / 100).toFixed(2);

    // Process DB deduction first
    const { data: dbResult } = await supabase.rpc('process_seller_withdrawal', {
      p_amount_cents: amount_cents,
      p_paypal_payout_id: null,
    });

    if (dbResult?.error) {
      return new Response(JSON.stringify({ error: dbResult.error }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Get seller's PayPal email
    const { data: wallet } = await supabase.from('seller_wallets').select('paypal_email').eq('user_id', user.id).single();
    const recipientEmail = paypal_email || wallet?.paypal_email;

    if (!recipientEmail) {
      return new Response(JSON.stringify({ error: 'PayPal email required for withdrawal' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Send PayPal payout
    const token = await getPayPalToken();
    const payoutRes = await fetch(`${PAYPAL_BASE}/v1/payments/payouts`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender_batch_header: {
          sender_batch_id: `WD_${user.id.slice(0, 8)}_${Date.now()}`,
          email_subject: 'TYT Marketplace Withdrawal',
          email_message: 'Your withdrawal has been processed.',
        },
        items: [{
          recipient_type: 'EMAIL',
          amount: { value: netUsd, currency: 'USD' },
          receiver: recipientEmail,
          note: 'TYT Marketplace seller withdrawal',
          sender_item_id: dbResult?.tx_id,
        }],
      }),
    });

    const payoutData = await payoutRes.json();
    const payoutId = payoutData.batch_header?.payout_batch_id;

    if (payoutId) {
      await supabase.from('wallet_transactions').update({ paypal_payout_id: payoutId, status: 'completed' }).eq('id', dbResult.tx_id);
    }

    await supabase.from('notifications').insert({
      user_id: user.id,
      kind: 'withdrawal',
      title: 'Withdrawal Processed',
      body: `$${netUsd} has been sent to ${recipientEmail}. Platform fee: $${(feeCents/100).toFixed(2)} (10%).`,
      link: '/wallet',
    });

    return new Response(JSON.stringify({
      success: true,
      payout_id: payoutId,
      net_usd: netUsd,
      fee_usd: (feeCents / 100).toFixed(2),
    }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
